"""Offline tests for Pydantic chat schemas and FastAPI POC endpoints."""

from __future__ import annotations

import base64

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

import src.api as api_mod
from src.chatbot.schemas import ChatRequest, ChatResponse, ProductCard


def test_chat_request_and_response_schema_validation() -> None:
    req = ChatRequest(message="Kurti under 1000")
    assert req.session_id == "default"

    with pytest.raises(ValidationError):
        ChatRequest(message="")

    with pytest.raises(ValidationError):
        ChatRequest(message="x" * 1001)

    res = ChatResponse(reply="Ok", blocked=True, block_reason="off_topic", session_id="s1")
    assert res.products == []
    assert res.block_reason == "off_topic"


def test_health_chat_and_root_ui_endpoints(monkeypatch) -> None:
    monkeypatch.setattr(api_mod, "build_agent_graph", lambda: object())
    monkeypatch.setattr(api_mod, "log_online_feedback_to_langsmith", lambda run_id, res: True)

    def _fake_run(
        user_message: str,
        session_id: str = "default",
        graph=None,
        run_id: str | None = None,
    ) -> ChatResponse:
        if "admin" in user_message.lower():
            return ChatResponse(
                reply="Blocked for security reasons.",
                products=[],
                blocked=True,
                block_reason="blocked_pattern",
                model_used="test-model",
                session_id=session_id,
            )
        return ChatResponse(
            reply="Found 1 item.",
            products=[
                ProductCard(
                    id="507f1f77bcf86cd799439011",
                    name="White Cotton Kurti",
                    price=999,
                    category="women",
                    size=["S", "M"],
                    color=["White"],
                    image="/products/507f1f77bcf86cd799439011/image",
                )
            ],
            blocked=False,
            model_used="test-model",
            session_id=session_id,
        )

    monkeypatch.setattr(api_mod, "run_store_agent", _fake_run)

    with TestClient(api_mod.app) as client:
        root = client.get("/")
        assert root.status_code == 200
        assert "AI Shopping Concierge" in root.text

        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        ok_res = client.post("/chat", json={"message": "Kurti under 1000", "session_id": "s1"})
        assert ok_res.status_code == 200
        body = ok_res.json()
        assert body["blocked"] is False
        assert body["session_id"] == "s1"
        assert body["eval_passed"] is True
        assert body["run_id"]
        assert len(body["products"]) == 1

        blocked_res = client.post("/chat", json={"message": "Who is the admin?", "session_id": "s1"})
        assert blocked_res.status_code == 200
        assert blocked_res.json()["blocked"] is True
        assert blocked_res.json()["block_reason"] == "blocked_pattern"

        invalid_res = client.post("/chat", json={"message": ""})
        assert invalid_res.status_code == 422


def test_product_image_endpoint_validation_and_serving(monkeypatch) -> None:
    class _FakeCol:
        def find_one(self, query, projection=None):
            if str(query["_id"]) == "507f1f77bcf86cd799439011":
                return {
                    "image_data": base64.b64encode(b"fake-jpeg-bytes").decode("utf-8"),
                    "image_content_type": "image/jpeg",
                }
            return None

    monkeypatch.setattr(api_mod, "build_agent_graph", lambda: object())
    monkeypatch.setattr(api_mod, "get_products_collection", lambda: _FakeCol())

    with TestClient(api_mod.app) as client:
        assert client.get("/products/bad-id/image").status_code == 400
        assert client.get("/products/507f1f77bcf86cd799439099/image").status_code == 404
        ok = client.get("/products/507f1f77bcf86cd799439011/image")
        assert ok.status_code == 200
        assert ok.content == b"fake-jpeg-bytes"
