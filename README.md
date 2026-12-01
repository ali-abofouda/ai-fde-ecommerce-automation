# AI FDE E-Commerce Store Automation

Enterprise Forward Deployed Engineering (FDE) platform modernizing a legacy e-commerce clothing store into the Egyptian RTL brand **Tab3 (طابع)** with a bilingual (English + Arabic) **LangGraph** AI Shopping Concierge, read-only **MongoDB** product discovery, multi-layer security guardrails, **LangSmith** observability, and automated online/offline evaluations.

---

## Key Capabilities

- **Unified Store & AI Platform (`src/main.py`):** Serves the RTL **Tab3 (طابع)** storefront (`EGP` currency, light/dark themes, search/sort/filters, cart, checkout, admin bulk import) alongside the floating **AI Concierge** (`frontend/src/components/ChatWidget.js`) with direct **Add to Bag** actions.
- **LangGraph ReAct Agent (`src/chatbot/agent.py`):** Explicit `input_guardrail -> agent <-> tools -> output_guardrail` workflow with thread-scoped session memory (`InMemorySaver` + history trimming) and multi-model Groq/Gemini fallbacks.
- **Defense-in-Depth Security (`src/chatbot/guardrails.py`):** Deterministic `0ms` pattern blocking, `Llama Prompt Guard 2` injection detection, bilingual store-scope classification, output leak filtering, and strict read-only MongoDB isolation (`products` collection only; `users`, `orders`, and `cart` remain unreachable to the agent).
- **Observability & Automated Evals (`src/evals/`):** Local and LangSmith-synced golden dataset benchmarks (`10/10 — 100.0%` pass rate), per-turn online evaluation feedback (`online_eval_pass`), and MongoDB `retriever` span tracing.

---

## Project Structure

```text
ai-fde-ecommerce-automation/
├── docs/                  # Discovery, technical report, agent, API, and eval docs
├── frontend/              # Integrated RTL Tab3 (طابع) storefront (EGP, Light/Dark, AI Concierge)
├── legacy_system/         # Isolated baseline e-commerce reference system
├── src/
│   ├── chatbot/           # LangGraph agent, prompts, memory, guardrails, schemas, tools
│   ├── evals/             # Golden dataset, online evaluator, offline & LangSmith runner
│   ├── store/             # Store backend routes, auth, models, and MongoDB adapter
│   ├── utils/             # Safe MongoDB query builders and image URL resolvers
│   ├── web/               # Standalone POC chat interface
│   ├── api.py             # Standalone POC FastAPI server (port 8001)
│   ├── config.py          # Typed pydantic-settings environment configuration
│   ├── database.py        # Read-only MongoDB access layer + Atlas DNS fallback
│   └── main.py            # Unified integrated FastAPI server (port 8000)
├── tests/                 # 24 offline unit & integration tests
├── .dockerignore          # Docker build context exclusions
├── .env.example           # Environment variables template (no secrets)
├── .gitignore             # Git ignore rules
├── docker-compose.yml     # Local full-stack and optional MongoDB orchestration
├── Dockerfile             # Multi-stage production container image
├── requirements.txt       # Python runtime and test dependencies
└── README.md              # Project overview and implementation roadmap
```

---

## Quick Start

```bash
# 1. Create virtual environment and install dependencies
uv venv .venv
.venv\Scripts\activate
uv pip install -r requirements.txt

# 2. Configure environment variables
cp .env.example .env
# Fill in MONGODB_URI, GROQ_API_KEY, and optionally LANGSMITH_API_KEY

# 3. Run unified storefront + AI Concierge (http://localhost:8000)
python -m src.main

# 4. Run automated tests and offline evaluation benchmark
pytest -v
python -m src.evals.offline_evals
```

---

## Documentation

Full technical documentation is available in **[docs/README.md](./docs/README.md)**.

---

## Implementation Roadmap

- [x] **Phase 1 — Discovery & Legacy Analysis:** Project flow, client requirements, architecture brainstorming, technical proposal, and local legacy system inspection.
- [x] **Phase 2 — Data Layer & Configuration:** MongoDB setup, CRUD operations, environment configuration, and helper utilities.
- [x] **Phase 3 — Agent & Security POC:** Structured ReAct agent development, input/output security guardrails, gateway failover, and end-to-end POC pipeline verification.
- [x] **Phase 4 — Integration & Evaluation:** Technical report, legacy system integration, online/offline evaluation logic, and benchmark runs.
- [x] **Phase 5 — Containerization & Deployment Hardening:** Multi-stage Docker image build, local orchestration, production integration verification, and cloud deployment manifests.
- [ ] **Phase 6 — Domain-Adapted Structured Tool Calling:** Fine-tuned model integration for strict JSON schema extraction and MongoDB query generation with automated evaluation benchmarks.
