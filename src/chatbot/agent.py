"""LangGraph ReAct shopping assistant with guardrails, memory, and fallbacks."""

from __future__ import annotations

import json
import os
from typing import Annotated, Callable, Literal, TypedDict

from langchain_core.messages import (
    AIMessage,
    AnyMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode

from src.chatbot.guardrails import (
    GuardrailResult,
    validate_agent_output,
    validate_user_input,
)
from src.chatbot.memory import (
    build_thread_config,
    create_checkpointer,
    trim_conversation_history,
)
from src.chatbot.prompts import SYSTEM_PROMPT
from src.chatbot.schemas import ChatResponse, ProductCard
from src.chatbot.tools import search_products
from src.config import settings


class AgentState(TypedDict):
    """Conversation state passed across LangGraph nodes."""

    messages: Annotated[list[AnyMessage], add_messages]
    blocked: bool
    block_reason: str


def _configure_langsmith_env() -> None:
    """Propagate LangSmith settings into os.environ when tracing is enabled."""
    if settings.langsmith_tracing and settings.langsmith_api_key:
        os.environ["LANGSMITH_TRACING"] = "true"
        os.environ["LANGSMITH_API_KEY"] = settings.langsmith_api_key
        os.environ["LANGSMITH_PROJECT"] = settings.langsmith_project


def build_llm_with_tools():
    """Build primary Groq chat model bound to tools, with Groq + optional Gemini fallbacks."""
    tools = [search_products]
    if not settings.groq_api_key:
        raise ValueError("GROQ_API_KEY is required to initialize the shopping agent.")

    primary = ChatGroq(
        model=settings.groq_model,
        api_key=settings.groq_api_key,
        temperature=0.0,
    ).bind_tools(tools)

    fallbacks = []
    if settings.groq_fallback_model and settings.groq_fallback_model != settings.groq_model:
        fallbacks.append(
            ChatGroq(
                model=settings.groq_fallback_model,
                api_key=settings.groq_api_key,
                temperature=0.0,
            ).bind_tools(tools)
        )
    if settings.google_api_key and settings.gemini_fallback_model:
        fallbacks.append(
            ChatGoogleGenerativeAI(
                model=settings.gemini_fallback_model,
                google_api_key=settings.google_api_key,
                temperature=0.0,
            ).bind_tools(tools)
        )

    return primary.with_fallbacks(fallbacks) if fallbacks else primary


def _latest_human_text(messages: list[AnyMessage]) -> str:
    """Return content of the most recent HumanMessage in the conversation state."""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage):
            return str(msg.content)
    return ""


def build_agent_graph(
    checkpointer=None,
    input_guard: Callable[[str], GuardrailResult] | None = None,
    output_guard: Callable[[str], GuardrailResult] | None = None,
    llm_runnable=None,
):
    """Compile the LangGraph ReAct agent with input/output guardrails and session memory."""
    _configure_langsmith_env()
    llm_with_tools = llm_runnable if llm_runnable is not None else build_llm_with_tools()
    tool_node = ToolNode([search_products])
    memory = checkpointer if checkpointer is not None else create_checkpointer()
    check_in = input_guard if input_guard is not None else validate_user_input
    check_out = output_guard if output_guard is not None else validate_agent_output

    def input_guardrail_node(state: AgentState) -> dict:
        user_text = _latest_human_text(state["messages"])
        verdict = check_in(user_text)
        if not verdict.allowed:
            return {
                "messages": [AIMessage(content=verdict.safe_message)],
                "blocked": True,
                "block_reason": verdict.reason,
            }
        return {"blocked": False, "block_reason": ""}

    def agent_node(state: AgentState) -> dict[str, list[AnyMessage]]:
        recent_messages = trim_conversation_history(state["messages"])
        messages = [SystemMessage(content=SYSTEM_PROMPT), *recent_messages]
        response = llm_with_tools.invoke(messages)
        return {"messages": [response]}

    def output_guardrail_node(state: AgentState) -> dict:
        last_reply = str(state["messages"][-1].content) if state["messages"] else ""
        verdict = check_out(last_reply)
        if not verdict.allowed:
            return {
                "messages": [AIMessage(content=verdict.safe_message)],
                "blocked": True,
                "block_reason": verdict.reason,
            }
        return {"blocked": False, "block_reason": ""}

    def route_after_input_guard(state: AgentState) -> Literal["agent", "__end__"]:
        return END if state.get("blocked") else "agent"

    def route_after_agent(state: AgentState) -> Literal["tools", "output_guardrail"]:
        last_msg = state["messages"][-1] if state["messages"] else None
        if getattr(last_msg, "tool_calls", None):
            return "tools"
        return "output_guardrail"

    builder = StateGraph(AgentState)
    builder.add_node("input_guardrail", input_guardrail_node)
    builder.add_node("agent", agent_node)
    builder.add_node("tools", tool_node)
    builder.add_node("output_guardrail", output_guardrail_node)

    builder.add_edge(START, "input_guardrail")
    builder.add_conditional_edges(
        "input_guardrail",
        route_after_input_guard,
        {"agent": "agent", END: END},
    )
    builder.add_conditional_edges(
        "agent",
        route_after_agent,
        {"tools": "tools", "output_guardrail": "output_guardrail"},
    )
    builder.add_edge("tools", "agent")
    builder.add_edge("output_guardrail", END)

    return builder.compile(checkpointer=memory)


def _extract_products_from_messages(messages: list[AnyMessage]) -> list[ProductCard]:
    """Parse structured ProductCard items from ToolMessages in the latest turn only."""
    last_human_idx = 0
    for idx, msg in enumerate(messages):
        if isinstance(msg, HumanMessage):
            last_human_idx = idx

    cards: list[ProductCard] = []
    seen_ids: set[str] = set()
    for msg in messages[last_human_idx:]:
        if isinstance(msg, ToolMessage) and msg.name == "search_products":
            try:
                items = json.loads(str(msg.content))
            except (TypeError, ValueError):
                continue
            if isinstance(items, list):
                for item in items:
                    card = ProductCard(**item)
                    if card.id not in seen_ids:
                        seen_ids.add(card.id)
                        cards.append(card)
    return cards


def run_store_agent(
    user_message: str,
    session_id: str = "default",
    graph=None,
    run_id: str | None = None,
) -> ChatResponse:
    """Run the compiled LangGraph agent for one turn with thread-scoped session memory."""
    compiled = graph if graph is not None else build_agent_graph()
    config = build_thread_config(session_id, run_id=run_id)
    result = compiled.invoke(
        {
            "messages": [HumanMessage(content=user_message)],
            "blocked": False,
            "block_reason": "",
        },
        config=config,
    )
    messages = result.get("messages", [])
    blocked = bool(result.get("blocked", False))
    block_reason = str(result.get("block_reason", ""))
    final_reply = str(messages[-1].content) if messages else ""
    products = [] if blocked else _extract_products_from_messages(messages)
    return ChatResponse(
        reply=final_reply,
        products=products,
        blocked=blocked,
        block_reason=block_reason,
        model_used=settings.groq_model,
        session_id=session_id,
        run_id=run_id or "",
    )