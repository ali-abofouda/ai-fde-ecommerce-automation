"""Short-term session memory and history trimming helpers for LangGraph."""

from __future__ import annotations

from typing import Any

from langchain_core.messages import AnyMessage, trim_messages
from langgraph.checkpoint.memory import InMemorySaver

MAX_HISTORY_MESSAGES = 10


def create_checkpointer() -> InMemorySaver:
    """Create a thread-scoped in-memory checkpointer for conversation sessions."""
    return InMemorySaver()


def trim_conversation_history(
    messages: list[AnyMessage],
    max_messages: int = MAX_HISTORY_MESSAGES,
) -> list[AnyMessage]:
    """Keep the most recent conversation turns without splitting tool call pairs."""
    return trim_messages(
        messages,
        max_tokens=max_messages,
        strategy="last",
        token_counter=len,
        start_on="human",
        include_system=False,
    )


def build_thread_config(
    session_id: str,
    run_id: str | None = None,
) -> dict[str, Any]:
    """Build the LangGraph runnable config dict binding execution to a thread_id."""
    config: dict[str, Any] = {"configurable": {"thread_id": session_id}}
    if run_id:
        config["run_id"] = run_id
        config["run_name"] = "luxe_store_chat"
        config["metadata"] = {"session_id": session_id}
    return config
