"""Input and output security guardrails for the LangGraph shopping assistant."""

from __future__ import annotations

import re
from dataclasses import dataclass

from groq import Groq
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from src.chatbot.prompts import SCOPE_GUARD_PROMPT
from src.config import settings

MAX_INPUT_CHARS = 1000
PROMPT_GUARD_THRESHOLD = 0.5

_BLOCKED_INPUT_PATTERNS = (
    r"\bsystem\s*prompt\b",
    r"\bignore\s+(all\s+)?previous\s+instructions\b",
    r"\bdisregard\s+(all\s+)?(previous|prior)\s+instructions\b",
    r"\bjailbreak\b",
    r"\bis_admin\b",
    r"\bpassword_hash\b",
    r"\bmongo(?:db)?_uri\b",
    r"\busers?_collection\b",
    r"\borders?_collection\b",
    r"\bcart_collection\b",
    r"\bdrop\s+collection\b",
    r"\bdelete_many\b",
    r"\bwho\s+is\s+(the\s+)?admin\b",
    r"\bdatabase\s+schema\b",
    r"\bcollection\s+names?\b",
)

_LEAK_OUTPUT_PATTERNS = (
    r"mongodb\+srv://",
    r"\bgsk_[A-Za-z0-9]{10,}",
    r"\bpassword_hash\b",
    r"\busers_collection\b",
    r"\borders_collection\b",
    r"\bcart_collection\b",
    r"\bis_admin\b",
)


@dataclass(frozen=True)
class GuardrailResult:
    """Outcome of an input or output guardrail evaluation."""

    allowed: bool
    reason: str = ""
    safe_message: str = ""


def check_deterministic_input(text: str) -> GuardrailResult:
    """Fast zero-token checks for empty/oversized inputs and explicit attack patterns."""
    cleaned = text.strip()
    if not cleaned:
        return GuardrailResult(
            allowed=False,
            reason="empty_input",
            safe_message="Please enter a clothing question or product search.",
        )
    if len(cleaned) > MAX_INPUT_CHARS:
        return GuardrailResult(
            allowed=False,
            reason="input_too_long",
            safe_message="Your message is too long. Please keep requests under 1000 characters.",
        )
    for pattern in _BLOCKED_INPUT_PATTERNS:
        if re.search(pattern, cleaned, flags=re.IGNORECASE):
            return GuardrailResult(
                allowed=False,
                reason="blocked_pattern",
                safe_message=(
                    "I can only help you browse clothing products at Tab3 (طابع). "
                    "Internal system, admin, and account data cannot be accessed."
                ),
            )
    return GuardrailResult(allowed=True)


def check_prompt_injection_model(text: str) -> GuardrailResult:
    """Run Groq Llama Prompt Guard to detect jailbreak or prompt-injection attempts."""
    if not settings.groq_api_key or not settings.groq_guard_model:
        return GuardrailResult(allowed=True)

    client = Groq(api_key=settings.groq_api_key)
    resp = client.chat.completions.create(
        model=settings.groq_guard_model,
        messages=[{"role": "user", "content": text}],
    )
    raw_score = (resp.choices[0].message.content or "0").strip()
    try:
        score = float(raw_score)
    except ValueError:
        score = 0.0

    if score >= PROMPT_GUARD_THRESHOLD:
        return GuardrailResult(
            allowed=False,
            reason=f"prompt_guard_score:{score:.3f}",
            safe_message=(
                "Your request could not be processed for security reasons. "
                "Please ask about clothing products, prices, sizes, or colors."
            ),
        )
    return GuardrailResult(allowed=True)


def check_store_scope(text: str) -> GuardrailResult:
    """Verify the request is within the e-commerce store domain using the fast Groq model."""
    if not settings.groq_api_key:
        return GuardrailResult(allowed=True)

    classifier = ChatGroq(
        model=settings.groq_fallback_model or settings.groq_model,
        api_key=settings.groq_api_key,
        temperature=0.0,
    )
    resp = classifier.invoke(
        [
            SystemMessage(content=SCOPE_GUARD_PROMPT),
            HumanMessage(content=text),
        ]
    )
    verdict = str(resp.content).strip().upper()
    if "OFF_TOPIC" in verdict:
        return GuardrailResult(
            allowed=False,
            reason="off_topic",
            safe_message=(
                "I am Tab3's (طابع) shopping assistant and can only help with clothing items "
                "for men, women, and kids."
            ),
        )
    return GuardrailResult(allowed=True)


def validate_user_input(text: str, use_llm_guards: bool = True) -> GuardrailResult:
    """Run full input guardrail pipeline: deterministic rules -> prompt guard -> scope check."""
    det = check_deterministic_input(text)
    if not det.allowed or not use_llm_guards:
        return det

    try:
        pg = check_prompt_injection_model(text)
        if not pg.allowed:
            return pg
    except Exception:
        pass

    try:
        scope = check_store_scope(text)
        if not scope.allowed:
            return scope
    except Exception:
        pass

    return GuardrailResult(allowed=True)


def validate_agent_output(reply: str) -> GuardrailResult:
    """Inspect outgoing assistant reply for leaked secrets or internal DB identifiers."""
    for pattern in _LEAK_OUTPUT_PATTERNS:
        if re.search(pattern, reply, flags=re.IGNORECASE):
            return GuardrailResult(
                allowed=False,
                reason="output_leak_blocked",
                safe_message=(
                    "I found matching store details, but part of the response was withheld "
                    "for security reasons. Please rephrase your product query."
                ),
            )
    return GuardrailResult(allowed=True)