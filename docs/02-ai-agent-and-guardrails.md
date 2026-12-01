# AI Agent, Session Memory & Guardrails Design

Detailed reference for the LangGraph shopping assistant located in `src/chatbot/`.

---

## 1. LangGraph StateGraph Flow (`src/chatbot/agent.py`)

```mermaid
flowchart TD
    S([START]) --> IG[input_guardrail]
    IG -->|blocked=True| E([END])
    IG -->|blocked=False| AG[agent]
    AG -->|tool_calls present| TL["tools (search_products)"]
    TL --> AG
    AG -->|final answer| OG[output_guardrail]
    OG --> E
```

### Graph State (`AgentState`)
- `messages`: `Annotated[list[AnyMessage], add_messages]` — conversation history managed by LangGraph.
- `blocked`: `bool` — reset to `False` at the start of every `run_store_agent` turn so a blocked query never locks out future valid turns on the same `thread_id`.
- `block_reason`: `str` — diagnostic tag (`empty_input`, `input_too_long`, `blocked_pattern`, `prompt_guard_score:...`, `off_topic`, `output_leak_blocked`).

### Grounded Product Card Extraction
- Structured `ProductCard` objects are parsed directly from `ToolMessage` JSON payloads emitted by `search_products` starting from the most recent `HumanMessage` (`_extract_products_from_messages`).
- This guarantees zero hallucinated product IDs, prices, or `/products/{id}/image` URLs and prevents stale cards from previous turns from reappearing.

---

## 2. Multi-Model Fallback Strategy

Configured via environment variables in `src/config.py`:
1. **Primary LLM:** `ChatGroq` (`GROQ_MODEL`, default `openai/gpt-oss-120b`, `temperature=0.0`) bound with `[search_products]`.
2. **Primary Fallback:** `ChatGroq` (`GROQ_FALLBACK_MODEL`, default `openai/gpt-oss-20b`) via `.with_fallbacks(...)`.
3. **Optional Secondary Fallback:** `ChatGoogleGenerativeAI` (`GEMINI_FALLBACK_MODEL`) when `GOOGLE_API_KEY` is configured.

---

## 3. Thread-Scoped Session Memory (`src/chatbot/memory.py`)

- **Checkpointer:** `InMemorySaver` via `create_checkpointer()`, bound to `session_id` (`{"configurable": {"thread_id": session_id}}`).
- **Context Window Control:** `trim_conversation_history(..., max_messages=10)` uses `strategy="last"` with `start_on="human"` so multi-turn follow-ups (such as *"What sizes are available for it?"*) retain context without splitting `AIMessage(tool_calls)` / `ToolMessage` pairs.

---

## 4. Defense-in-Depth Security (`src/chatbot/guardrails.py`)

| Stage | Mechanism | Latency / Cost | What It Blocks |
| :--- | :--- | :--- | :--- |
| 1. Deterministic Pre-Check | `check_deterministic_input` | ~0 ms, 0 tokens | Empty messages, inputs `> 1000` chars, explicit DB/admin/injection patterns (`system prompt`, `ignore previous instructions`, `is_admin`, `password_hash`, `users_collection`, `drop collection`) |
| 2. Prompt Injection Classifier | `check_prompt_injection_model` | Fast API call (`meta-llama/llama-prompt-guard-2-86m`) | Jailbreak and prompt-injection probabilities `>= 0.5` |
| 3. Bilingual Scope Guard | `check_store_scope` | Fast Groq classifier (`SCOPE_GUARD_PROMPT`) | Off-topic queries unrelated to clothing/shopping in English or Arabic (e.g., cooking recipes, coding, trivia) |
| 4. Output Leak Check | `validate_agent_output` | ~0 ms, 0 tokens | Outgoing replies containing `mongodb+srv://`, `gsk_...` keys, `password_hash`, `is_admin`, or internal collection names |

---

## 5. Bilingual Support (`src/chatbot/prompts.py`)

- `SYSTEM_PROMPT` instructs the agent to understand English and Arabic (including Egyptian Arabic), translate user intent into English catalog filters (`men`, `women`, `kids`, colors, sizes, keywords), price items in `EGP`, and reply in the user's language.
