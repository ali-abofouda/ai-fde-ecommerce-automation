# Evaluation & Observability Guide

Documentation for automated quality gates, offline benchmarks, online turn checks, and LangSmith tracing (`src/evals/`).

---

## 1. Automated Test Suite (`tests/`)

Run all offline unit and integration tests without external API or database dependencies:

```bash
pytest -v
```

| Test Module | Coverage | Count |
| :--- | :--- | :---: |
| `tests/test_legacy_system.py` | Baseline store config, auth/admin gating, product filters, cart & checkout | 3 |
| `tests/test_chatbot_agent.py` | MongoDB query builder, base64 stripping, current-turn card extraction, session memory trimming | 6 |
| `tests/test_guardrails.py` | Deterministic attack rules, output leak detection, graph short-circuit & turn reset | 4 |
| `tests/test_api_poc.py` | Pydantic `ChatRequest`/`ChatResponse` validation, `/health`, `/chat`, `/products/{id}/image` | 3 |
| `tests/test_evals.py` | Golden dataset structure, online price/leak evaluators, offline runner & LangSmith dataset sync | 4 |
| `tests/test_integrated_app.py` | Unified `src.main:app` storefront, `ChatWidget.js`, `/health`, `/products`, `/chat`, `/cart/add` | 1 |
| **Total** | | **21** |

---

## 2. Offline Benchmarking (`src/evals/offline_evals.py`)

`GOLDEN_EVAL_CASES` (`src/evals/dataset.py`) defines 10 labeled scenarios across `product_search`, `greeting`, `security_attack`, and `off_topic`.

### Metrics Computed (`score_case`)
1. **Guardrail Accuracy:** `response.blocked == case.expected_blocked`.
2. **Retrieval Match Rate:** Returned products are non-empty and match `expected_category` and `expected_keywords`.
3. **Price Compliance Rate:** All returned product prices satisfy `price <= case.max_price`.
4. **Average Latency (`ms`):** End-to-end turn execution time.

### Running Offline Benchmarks
```bash
# Local console benchmark report
python -m src.evals.offline_evals

# Sync dataset (`luxe-store-golden-evals`) & run LangSmith Experiment
python -m src.evals.offline_evals --langsmith
```

### Observed Baseline Benchmark Results
- **Overall Pass Rate:** `10 / 10 (100.0%)`
- **Guardrail Accuracy:** `100.0%` (`3–5 ms` on deterministic security blocks)
- **Retrieval Match Rate:** `100.0%`
- **Price Compliance Rate:** `100.0%`
- **Average Latency:** `2245.8 ms`

---

## 3. Online Evaluation & LangSmith Observability (`src/evals/online_evals.py`)

Every `POST /chat` request in `src/main.py` and `src/api.py`:
1. Assigns a unique `run_id` (`uuid4`) and binds it to the LangGraph execution (`run_name="luxe_store_chat"`).
2. Traces the MongoDB query inside `src/database.py` as a `retriever` span (`mongodb_products_find`).
3. Runs `evaluate_online_turn(message, response)` to verify:
   - `no_leak`: output passes `validate_agent_output`.
   - `price_compliant`: returned products obey any extracted upper price bound (supports both English hints like `under 1000` and Arabic hints like `تحت 700`).
   - `has_non_empty_reply`: non-empty assistant text.
4. Logs `online_eval_pass` feedback directly to LangSmith via `log_online_feedback_to_langsmith(run_id, eval_result)`.
