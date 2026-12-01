# Architecture & Technical Evaluation Report

> **Status:** Completed
> **System:** LUXE Integrated E-Commerce Store & Bilingual AI Shopping Concierge (`src/main.py` + `frontend/`)

---

## 1. Executive Summary

LUXE's baseline storefront (`legacy_system/`) was modernized into a unified FastAPI + MongoDB + LangGraph platform (`src/main.py`) with a corner AI Shopping Concierge (`frontend/src/components/ChatWidget.js`). Shoppers can search the 101-product catalog in natural English or Arabic, switch store prices to `EGP`, inspect product pages, and add recommended items directly to their cart while enforcing read-only database isolation, multi-layer security guardrails, and LangSmith observability.

---

## 2. System Architecture

```mermaid
flowchart TB
    U["Shopper Browser (frontend/ — EGP + RTL/LTR auto)"]
    API["Unified FastAPI Monolith (src/main.py :8000)"]

    subgraph STORE["Legacy-Compatible Store Routes (src/store/)"]
        SR["/products, /cart, /orders, /auth"]
    end

    subgraph AI["LangGraph AI Concierge (src/chatbot/)"]
        IG["input_guardrail<br/>(Deterministic 0ms + Llama Prompt Guard 2 + Scope Guard)"]
        AG["agent<br/>(Groq Primary + Groq/Gemini Fallback + Session Memory)"]
        TL["tools<br/>(search_products — Read-Only MongoDB)"]
        OG["output_guardrail<br/>(Secret & Schema Leak Prevention)"]
    end

    DB[("MongoDB Atlas (ecommerce_db)")]
    OBS["LangSmith Tracing + Online Evals Feedback"]

    U <-->|REST / JSON| API
    API --> SR
    API --> IG
    IG -->|blocked=True| API
    IG -->|allowed| AG
    AG -->|tool_calls| TL
    TL --> AG
    AG -->|final answer| OG
    OG --> API
    SR <-->|read/write| DB
    TL -->|read-only `products` find()| DB
    API --> OBS
```

---

## 3. Key Engineering Decisions

1. **LangGraph ReAct StateGraph (`src/chatbot/agent.py`):**
   - Explicitly models `input_guardrail -> agent <-> tools -> output_guardrail -> END` with `Literal` conditional edge routing.
   - Resets `blocked` and `block_reason` on every incoming turn so prior blocked prompts never lock out subsequent valid queries on the same `thread_id`.
2. **Thread-Scoped Session Memory (`src/chatbot/memory.py`):**
   - Uses `InMemorySaver` keyed by `session_id` (`thread_id`) and `trim_conversation_history(..., max_messages=10, start_on="human")` to preserve multi-turn context (e.g., `"What sizes are available for it?"`) without splitting tool-call pairs or bloating token cost.
   - Product cards are parsed directly from `ToolMessage` payloads in the latest turn only (`_extract_products_from_messages`), eliminating hallucinated IDs, prices, and `/products/{id}/image` links.
3. **Defense-in-Depth Guardrails (`src/chatbot/guardrails.py`):**
   - **Stage 1 (Deterministic Pre-Check, 0ms):** Rejects empty/oversized inputs (`> 1000` chars) and explicit patterns (`system prompt`, `ignore previous instructions`, `is_admin`, `password_hash`, `users_collection`, `drop collection`).
   - **Stage 2 (Prompt Injection Classifier):** Calls `meta-llama/llama-prompt-guard-2-86m` on Groq (`score >= 0.5` blocks).
   - **Stage 3 (Bilingual Store Scope Guard):** Fast Groq classifier (`STORE_RELATED` vs `OFF_TOPIC`) supporting English and Arabic queries while blocking unrelated tasks.
   - **Stage 4 (Read-Only Data Isolation & Output Leak Check):** `read_only_find_products()` strictly scopes AI queries to `products`, excludes `image_data` base64 blobs, enforces `limit <= 20`, and `validate_agent_output()` blocks credential or schema leaks.
4. **Atlas Connectivity Resilience (`src/database.py`):**
   - Appends public DNS fallback nameservers (`8.8.8.8`, `1.1.1.1`) to `dnspython`'s default resolver when connecting via `mongodb+srv://` to mitigate transient local ISP SRV timeouts.

---

## 4. Evaluation Results

### Automated Unit & Integration Suite (`pytest -v`)
- **Total Passing:** **20 / 20 tests** across:
  - `tests/test_legacy_system.py` (3 tests)
  - `tests/test_chatbot_agent.py` (6 tests)
  - `tests/test_guardrails.py` (4 tests)
  - `tests/test_api_poc.py` (3 tests)
  - `tests/test_evals.py` (3 tests)
  - `tests/test_integrated_app.py` (1 end-to-end unified app test)

### Live Offline Benchmark (`python -m src.evals.offline_evals` — 10 Golden Cases)
- **Overall Pass Rate:** **10 / 10 (100.0%)**
- **Guardrail Accuracy:** **100.0%** (deterministic attacks blocked in `3–5 ms`; off-topic blocked via `Scope Guard`)
- **Retrieval Match Rate:** **100.0%**
- **Price Compliance Rate:** **100.0%**
- **Average Latency:** **2245.8 ms**

### Live Bilingual & Online Evaluation Check
- Arabic query (`"عايز تيشيرت رجالي تحت 700 جنيه"`) resolved to `Classic Black Tee` (`499 EGP`), replied in Arabic, and passed `evaluate_online_turn` (`no_leak=True`, `price_compliant=True`, `inferred_max_price=700`).
- Live requests emit root `luxe_store_chat` traces, child `mongodb_products_find` retriever spans, and automated `online_eval_pass` feedback directly to LangSmith.
