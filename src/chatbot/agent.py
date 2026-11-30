"""LangGraph ReAct shopping assistant with Groq primary and multi-model fallback."""

from __future__ import annotations

import json
import os
from typing import Annotated, TypedDict

from langchain_core.messages import AnyMessage, SystemMessage, ToolMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from langgraph.graph import START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition

from src.chatbot.prompts import SYSTEM_PROMPT
from src.chatbot.schemas import ChatResponse, ProductCard
from src.chatbot.tools import search_products
from src.config import settings


class AgentState(TypedDict):
    """Conversation state passed across LangGraph nodes."""

    messages: Annotated[list[AnyMessage], add_messages]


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


def build_agent_graph():
    """Compile the LangGraph ReAct agent graph (agent <-> tools)."""
    _configure_langsmith_env()
    llm_with_tools = build_llm_with_tools()
    tool_node = ToolNode([search_products])

    def agent_node(state: AgentState) -> dict[str, list[AnyMessage]]:
        messages = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
        response = llm_with_tools.invoke(messages)
        return {"messages": [response]}

    builder = StateGraph(AgentState)
    builder.add_node("agent", agent_node)
    builder.add_node("tools", tool_node)

    builder.add_edge(START, "agent")
    builder.add_conditional_edges("agent", tools_condition)
    builder.add_edge("tools", "agent")

    return builder.compile()


def _extract_products_from_messages(messages: list[AnyMessage]) -> list[ProductCard]:
    """Parse structured ProductCard items directly from search_products ToolMessage outputs."""
    cards: list[ProductCard] = []
    seen_ids: set[str] = set()
    for msg in messages:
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


def run_store_agent(user_message: str, graph=None) -> ChatResponse:
    """Run the compiled LangGraph agent for one user query and return a structured ChatResponse."""
    compiled = graph if graph is not None else build_agent_graph()
    result = compiled.invoke({"messages": [("user", user_message)]})
    messages = result.get("messages", [])
    final_reply = str(messages[-1].content) if messages else ""
    products = _extract_products_from_messages(messages)
    return ChatResponse(
        reply=final_reply,
        products=products,
        blocked=False,
        model_used=settings.groq_model,
    )
