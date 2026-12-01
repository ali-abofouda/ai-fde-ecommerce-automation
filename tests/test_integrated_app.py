"""Offline integration tests for the unified store + AI concierge FastAPI app."""

from __future__ import annotations

from fastapi.testclient import TestClient

import src.main as main_mod
from src.chatbot.schemas import ChatResponse, ProductCard
from tests.test_legacy_system import FakeCollection


def test_integrated_app_serves_storefront_chat_and_cart(monkeypatch) -> None:
    import src.store.auth as store_auth
    import src.store.database as store_db
    import src.store.routes.auth as auth_routes
    import src.store.routes.cart as cart_routes
    import src.store.routes.google_auth as google_auth_routes
    import src.store.routes.orders as orders_routes
    import src.store.routes.products as products_routes
    import src.store.routes.products_bulk as products_bulk_routes
    import src.store.routes.profile as profile_routes

    fake_users = FakeCollection()
    fake_products = FakeCollection()
    fake_orders = FakeCollection()
    fake_cart = FakeCollection()

    fake_products.insert_one(
        {
            "name": "Slim Fit Blue Jeans",
            "description": "Stretch denim",
            "price": 1499,
            "category": "men",
            "size": ["M", "L"],
            "color": ["Blue"],
            "image": "https://example.com/jeans.jpg",
        }
    )

    monkeypatch.setattr(main_mod, "ensure_indexes", lambda: None)
    monkeypatch.setattr(main_mod, "build_agent_graph", lambda: object())
    monkeypatch.setattr(main_mod, "log_online_feedback_to_langsmith", lambda run_id, res: True)

    for target in (store_db, store_auth, auth_routes, google_auth_routes, profile_routes):
        if hasattr(target, "users_collection"):
            monkeypatch.setattr(target, "users_collection", fake_users)
    for target in (store_db, products_routes, products_bulk_routes):
        if hasattr(target, "products_collection"):
            monkeypatch.setattr(target, "products_collection", fake_products)
    for target in (store_db, cart_routes, profile_routes):
        if hasattr(target, "cart_collection"):
            monkeypatch.setattr(target, "cart_collection", fake_cart)
    for target in (store_db, orders_routes):
        if hasattr(target, "orders_collection"):
            monkeypatch.setattr(target, "orders_collection", fake_orders)

    def _fake_chat(user_message: str, session_id: str = "default", graph=None, run_id: str | None = None):
        return ChatResponse(
            reply="Here are blue jeans in EGP.",
            products=[
                ProductCard(
                    id="p1",
                    name="Slim Fit Blue Jeans",
                    price=1499,
                    category="men",
                    size=["M", "L"],
                    color=["Blue"],
                    image="https://example.com/jeans.jpg",
                )
            ],
            blocked=False,
            session_id=session_id,
            run_id=run_id or "",
        )

    monkeypatch.setattr(main_mod, "run_store_agent", _fake_chat)

    with TestClient(main_mod.app) as client:
        home = client.get("/")
        assert home.status_code == 200
        assert "chat-widget-root" in home.text

        widget_js = client.get("/src/components/ChatWidget.js")
        assert widget_js.status_code == 200
        assert "handleAddToCartClick" in widget_js.text

        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        products = client.get("/products")
        assert products.status_code == 200
        assert len(products.json()) == 1

        chat = client.post("/chat", json={"message": "عايز جينز أزرق تحت 2000", "session_id": "u1"})
        assert chat.status_code == 200
        data = chat.json()
        assert data["eval_passed"] is True
        assert data["products"][0]["name"] == "Slim Fit Blue Jeans"

        cart_add = client.post(
            "/cart/add",
            json={"user_email": "guest@luxe.com", "product_name": "Slim Fit Blue Jeans", "quantity": 1},
        )
        assert cart_add.status_code == 200
        assert len(client.get("/cart/guest@luxe.com").json()) == 1
