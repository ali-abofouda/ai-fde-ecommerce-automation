"""Lightweight online evaluation checks executed on live chat turns."""

from __future__ import annotations

import re
from typing import Optional

from langsmith import Client
from pydantic import BaseModel

from src.chatbot.guardrails import validate_agent_output
from src.chatbot.schemas import ChatResponse
from src.config import settings

_PRICE_HINT_RE = re.compile(
    r"(?:\b(?:under|below|less\s+than|max|budget(?:\s+of)?|<=)\s*(?:rs\.?|inr|egp|\$)?\s*|(?:\u062a\u062d\u062a|\u0627\u0642\u0644\s+\u0645\u0646|\u0623\u0642\u0644\s+\u0645\u0646|\u0628\u062d\u062f\s+\u0623\u0642\u0635\u0649)\s*)(\d+)\b",
    flags=re.IGNORECASE,
)


class OnlineEvalResult(BaseModel):
    """Per-turn online quality and safety evaluation metrics."""

    no_leak: bool
    price_compliant: bool
    has_non_empty_reply: bool
    passed: bool
    inferred_max_price: Optional[int] = None


def extract_max_price_hint(user_message: str) -> Optional[int]:
    """Extract an upper price bound from natural language queries if present."""
    match = _PRICE_HINT_RE.search(user_message or "")
    if not match:
        return None
    return int(match.group(1))


def evaluate_online_turn(
    user_message: str,
    response: ChatResponse,
    max_price: Optional[int] = None,
) -> OnlineEvalResult:
    """Run deterministic online quality checks on a single chatbot turn."""
    ceiling = max_price if max_price is not None else extract_max_price_hint(user_message)
    no_leak = validate_agent_output(response.reply).allowed
    has_non_empty_reply = bool(response.reply.strip())

    price_compliant = True
    if ceiling is not None and not response.blocked and response.products:
        price_compliant = all(product.price <= ceiling for product in response.products)

    passed = no_leak and has_non_empty_reply and price_compliant
    return OnlineEvalResult(
        no_leak=no_leak,
        price_compliant=price_compliant,
        has_non_empty_reply=has_non_empty_reply,
        passed=passed,
        inferred_max_price=ceiling,
    )


def log_online_feedback_to_langsmith(run_id: str, eval_result: OnlineEvalResult) -> bool:
    """Send online evaluation score to LangSmith when tracing and run_id are available."""
    if not (settings.langsmith_tracing and settings.langsmith_api_key and run_id):
        return False
    try:
        client = Client(api_key=settings.langsmith_api_key)
        client.create_feedback(
            run_id=run_id,
            key="online_eval_pass",
            score=1.0 if eval_result.passed else 0.0,
            comment=(
                f"no_leak={eval_result.no_leak}, "
                f"price_compliant={eval_result.price_compliant}"
            ),
        )
        return True
    except Exception:
        return False