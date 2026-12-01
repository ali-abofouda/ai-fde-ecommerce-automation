"""Offline unit and graph-flow tests for MongoDB product utilities and the LangGraph shopping agent."""

from __future__ import annotations

import json
from typing import Any

from bson import ObjectId
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from src.chatbot.agent import _extract_products_from_messages, run_store_agent
from src.chatbot.memory import build_thread_config, trim_conversation_history
from src.database import read_only_find_products
from src.utils.images import resolve_product_image_url
from src.utils.mongo import build_product_query, format_product_document


class _FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def limit(self, n: int) -> "_FakeCursor":
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class _FakeProductsCollection:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self.docs = docs
        self.last_projection: dict[str, int] | None = None

    def find(self, query: dict[str, Any], projection: dict[str, int] | None = None) -> _FakeCursor:
        self.last_projection = projection
        out = []
        for doc in self.docs:
            copied = dict(doc)
            if projection:
                for k, v in projection.items():
                    if v == 0:
                        copied.pop(k, None)
            out.append(copied)
        return _FakeCursor(out)


def test_build_product_query_handles_filters_and_case_insensitivity() -> None:
    query = build_product_query(
        category="Men",
        min_price=500,
        max_price=1500,
        color="Blue",
        size="M",
        keyword="jeans",
    )
    assert query["category"] == {"$regex": "^Men$", "$options": "i"}
    assert query["price"] == {"$gte": 500, "$lte": 1500}
    assert query["color"] == {"$regex": "Blue", "$options": "i"}
    assert query["size"] == {"$regex": "^M$", "$options": "i"}
    assert len(query["$or"]) == 2


def test_read_only_find_products_strips_base64_and_formats_image_url() -> None:
    oid = ObjectId()
    fake_col = _FakeProductsCollection(
        [
            {
                "_id": oid,
                "name": "White Cotton Kurti",
                "description": "Soft cotton kurti",
                "price": 999,
                "category": "Women",
                "size": ["S", "M"],
                "color": ["White"],
                "image_data": "BASE64_HUGE_PAYLOAD",
                "image_content_type": "image/jpeg",
            }
        ]
    )

    docs = read_only_find_products({}, limit=5, collection=fake_col)
    assert fake_col.last_projection == {"image_data": 0, "image_content_type": 0}
    assert "image_data" not in docs[0]

    formatted = format_product_document(docs[0])
    assert formatted["id"] == str(oid)
    assert formatted["category"] == "women"
    assert formatted["image"] == f"/products/{oid}/image"
    assert resolve_product_image_url({"image": "https://cdn.example.com/a.jpg"}) == "https://cdn.example.com/a.jpg"


def test_extract_products_from_messages_deduplicates_tool_results() -> None:
    payload = [
        {
            "id": "abc123",
            "name": "Slim Fit Blue Jeans",
            "description": "Denim",
            "price": 1499,
            "category": "men",
            "size": ["M"],
            "color": ["Blue"],
            "image": "/products/abc123/image",
        }
    ]
    messages = [
        ToolMessage(content=json.dumps(payload), name="search_products", tool_call_id="t1"),
        ToolMessage(content=json.dumps(payload), name="search_products", tool_call_id="t2"),
        AIMessage(content="Found 1 matching item."),
    ]
    cards = _extract_products_from_messages(messages)
    assert len(cards) == 1
    assert cards[0].name == "Slim Fit Blue Jeans"
    assert cards[0].price == 1499


def test_extract_products_only_from_latest_turn() -> None:
    old_payload = [
        {
            "id": "old1",
            "name": "White Cotton Kurti",
            "description": "Kurti",
            "price": 999,
            "category": "women",
            "size": ["S"],
            "color": ["White"],
            "image": "/products/old1/image",
        }
    ]
    new_payload = [
        {
            "id": "new1",
            "name": "Slim Fit Blue Jeans",
            "description": "Denim",
            "price": 1499,
            "category": "men",
            "size": ["M"],
            "color": ["Blue"],
            "image": "/products/new1/image",
        }
    ]
    messages = [
        HumanMessage(content="Kurti for women"),
        ToolMessage(content=json.dumps(old_payload), name="search_products", tool_call_id="t0"),
        AIMessage(content="Here is a kurti."),
        HumanMessage(content="Blue jeans for men"),
        ToolMessage(content=json.dumps(new_payload), name="search_products", tool_call_id="t1"),
        AIMessage(content="Here are blue jeans."),
    ]
    cards = _extract_products_from_messages(messages)
    assert len(cards) == 1
    assert cards[0].id == "new1"


def test_run_store_agent_with_stub_graph() -> None:
    class _StubGraph:
        def invoke(self, payload: dict[str, Any], config: dict[str, Any] | None = None) -> dict[str, Any]:
            assert len(payload["messages"]) == 1
            assert isinstance(payload["messages"][0], HumanMessage)
            assert payload["messages"][0].content == "Hi there!"
            assert config == {"configurable": {"thread_id": "sess-42"}}
            return {"messages": [AIMessage(content="Hello! How can I help you today?")]}

    response = run_store_agent("Hi there!", session_id="sess-42", graph=_StubGraph())
    assert response.reply == "Hello! How can I help you today?"
    assert response.products == []
    assert response.blocked is False
    assert response.session_id == "sess-42"


def test_memory_helpers_trim_cleanly_and_build_thread_config() -> None:
    assert build_thread_config("user-7") == {"configurable": {"thread_id": "user-7"}}
    msgs = [
        HumanMessage(content="turn 1"),
        AIMessage(content="reply 1"),
        HumanMessage(content="turn 2"),
        AIMessage(content="reply 2"),
        HumanMessage(content="turn 3"),
        AIMessage(content="reply 3"),
    ]
    trimmed = trim_conversation_history(msgs, max_messages=3)
    assert isinstance(trimmed[0], HumanMessage)
    assert [m.content for m in trimmed] == ["turn 3", "reply 3"]
