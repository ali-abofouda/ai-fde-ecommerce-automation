"""FastAPI server for the AI shopping assistant POC."""

from __future__ import annotations

import base64
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles

from src.chatbot.agent import build_agent_graph, run_store_agent
from src.chatbot.schemas import ChatRequest, ChatResponse
from src.config import settings
from src.database import get_products_collection
from src.evals.online_evals import evaluate_online_turn, log_online_feedback_to_langsmith

WEB_DIR = Path(__file__).resolve().parent / "web"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Compile the LangGraph agent once on startup and reuse it across requests."""
    app.state.agent_graph = build_agent_graph()
    yield


app = FastAPI(
    title="LUXE AI Shopping Assistant POC",
    version="0.1.0",
    lifespan=lifespan,
)


@app.get("/health")
def health_check() -> dict[str, str | bool]:
    """Return service and configuration readiness."""
    return {
        "status": "ok",
        "environment": settings.app_env,
        "model": settings.groq_model,
        "langsmith_tracing": settings.langsmith_tracing,
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    """Process a user query through guardrails, session memory, LangGraph, and online evals."""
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


@app.get("/products/{product_id}/image")
def get_product_image(product_id: str) -> Response:
    """Serve stored product image bytes for product cards rendered in the POC UI."""
    try:
        oid = ObjectId(product_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=400, detail="Invalid product ID")

    doc = get_products_collection().find_one(
        {"_id": oid},
        {"image_data": 1, "image_content_type": 1},
    )
    if not doc or not doc.get("image_data"):
        raise HTTPException(status_code=404, detail="Image not found")

    image_bytes = base64.b64decode(doc["image_data"])
    return Response(
        content=image_bytes,
        media_type=doc.get("image_content_type") or "image/jpeg",
        headers={"Cache-Control": "public, max-age=86400"},
    )


if WEB_DIR.exists():
    app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="poc_web")


if __name__ == "__main__":
    uvicorn.run("src.api:app", host="0.0.0.0", port=8001, reload=False)