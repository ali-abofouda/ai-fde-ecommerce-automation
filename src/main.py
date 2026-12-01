"""Unified production FastAPI monolith integrating Tab3 (طابع) Egyptian apparel store and AI Concierge."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from src.chatbot.agent import build_agent_graph, run_store_agent
from src.chatbot.schemas import ChatRequest, ChatResponse
from src.config import settings
from src.evals.online_evals import evaluate_online_turn, log_online_feedback_to_langsmith
from src.store.database import ensure_indexes
from src.store.routes import auth, cart, google_auth, orders, products, products_bulk, profile

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize MongoDB account indexes and compile the LangGraph agent once on startup."""
    ensure_indexes()
    app.state.agent_graph = build_agent_graph()
    yield


app = FastAPI(
    title="Tab3 (طابع) Integrated E-Commerce & AI Concierge",
    version="1.0.0",
    lifespan=lifespan,
)

STORE_ROUTE_MODULES = (products, products_bulk, orders, cart, auth, google_auth, profile)
for module in STORE_ROUTE_MODULES:
    app.include_router(module.read_router)
    app.include_router(module.write_router)


@app.get("/config")
def frontend_config() -> dict[str, str]:
    """Provide same-origin ingestion base URL for the storefront frontend."""
    return {"ingestion_base_url": ""}


@app.get("/health")
def health_check() -> dict[str, str | bool]:
    """Return integrated application health and AI tracing status."""
    return {
        "status": "ok",
        "environment": settings.app_env,
        "model": settings.groq_model,
        "langsmith_tracing": settings.langsmith_tracing,
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    """Handle storefront AI concierge requests with guardrails, memory, and online evals."""
    graph = getattr(app.state, "agent_graph", None)
    run_id = str(uuid.uuid4())
    response = run_store_agent(
        user_message=request.message,
        session_id=request.session_id,
        graph=graph,
        run_id=run_id,
    )
    eval_result = evaluate_online_turn(request.message, response)
    response.eval_passed = eval_result.passed
    response.run_id = run_id
    log_online_feedback_to_langsmith(run_id, eval_result)
    return response


if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")


if __name__ == "__main__":
    uvicorn.run("src.main:app", host="0.0.0.0", port=8000, reload=False)
