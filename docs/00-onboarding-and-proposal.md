# Onboarding, Brainstorming & Technical Proposal

> **Status:** In Progress
> **Scope:** Document client requirements, legacy system constraints, proposed AI architecture, and POC acceptance criteria.

---

## 1. Project Flow & Client Onboarding
- **Business Domain:** E-Commerce Store Automation (Clothing marketplace for Men, Women, and Kids)
- **FDE Engagement Flow:**
  1. **Legacy Discovery:** Analyze the client's existing FastAPI/Python e-commerce app and its database structure.
  2. **POC Development:** Build an AI chatbot POC capable of translating natural language product queries (e.g., `"Kurti for women under 1000"`, `"jeans for men under 2000"`) into accurate database-backed results.
  3. **Security & Governance:** Add guardrails, AI gateway (**Portkey** for token/cost monitoring and request logging), and observability/tracing (**Logfire**).
  4. **Production Integration:** Integrate the AI assistant directly into the client's existing web UI (chat widget + direct add-to-cart flow) and containerize for deployment.
- **Core Pain Points:**
  - Manual multi-step filtering (price, gender, category, season) and scrolling from scratch creates UX friction as the catalog grows.
  - Unstructured user intent (e.g., `"t-shirt in a specific price range suitable for winter or summer"`) cannot be expressed through rigid UI filter dropdowns alone.
- **Primary Stakeholders & Users:**
  - **End Customers:** Shoppers looking for fast, conversational product discovery and direct cart actions.
  - **Client Engineering & Infra Team:** Owners of the legacy e-commerce backend, database schema, and deployment infrastructure; key partners for integration, security sign-off, and production rollout.
  - **AI FDE (Forward Deployed Engineer):** Responsible for requirement discovery, POC delivery, security guardrails, evaluation frameworks, and end-to-end integration.

## 2. Brainstorming & Opportunity Mapping
- **Discovered Client Tech Stack:**
  - **Backend:** FastAPI (Python)
  - **Frontend:** HTML, CSS, JavaScript
  - **Database:** MongoDB (`products`, `users` with `is_admin` flag, `cart`, `orders`)
  - **Deployment Target:** Containerized cloud-ready runtime (Docker / Cloud Run compatible)
- **Candidate Automation Workflows:**
  - **Text-to-NoSQL Product Discovery Chatbot:** ReAct agent (`Reason + Act`) that handles conversational greetings directly and converts product queries into read-only MongoDB queries, returning structured product cards (`name`, `price`, `image`, etc.) for direct add-to-cart.
  - **Excluded Scope:** No Voice AI / TTS-STT, no no-code tools (`n8n`/`Langflow`), no write/admin DB permissions for the chatbot.
- **Proposed AI Stack Decisions:**
  - **Agent Framework:** `Pydantic AI` (type-safe structured outputs, native Pydantic validation, Logfire ecosystem)
  - **LLM Provider:** `Groq` (API-based, fast inference, tight-budget friendly; supports free tier)
  - **AI Gateway & Failover:** `Portkey` (backup/fallback LLM routing, token/cost tracking, request logging)
  - **Security & Guardrails:** Input/output guardrails (Groq Guard / Llama Guard + strict read-only MongoDB isolation blocking `users`/`orders` access, prompt injection, jailbreaks, and off-topic queries)
  - **Observability & Evaluation:** `Pydantic Logfire` (tracing, auditing, token/cost telemetry) + automated online/offline evaluations
- **Constraints (Latency, Accuracy, Security, Legacy Compatibility):**
  - **Tight Budget & Zero-Cost Local Dev:** Client requires a very low-cost API LLM solution; locally we enforce zero paid cloud billing (`Docker` / `MongoDB Atlas Free Tier`, free-tier APIs such as Groq/Gemini, and optional Portkey/Logfire with local telemetry fallbacks).
  - **Strict Read-Only DB Access:** Chatbot must only read `products` and never mutate data or leak `users`/`is_admin` or `orders` data.
  - **High Availability:** Gateway fallback must switch to a backup model if the primary LLM fails.

## 3. Solution Proposal & Architecture Sketch
- **Proposed Stack:** FastAPI, Pydantic AI, Groq (with Portkey Gateway failover), Groq/Llama Guardrails, MongoDB (read-only `products` access), Pydantic Logfire, Online & Offline Evaluations, Docker (plus Cloud Run deployment manifests).
- **Internal Architecture Review:**
  - **Level 1 Flow:** Corner chat widget -> FastAPI endpoint -> Pydantic AI structured ReAct agent -> read-only query scoped strictly to MongoDB `products` (zero access to `users`, `cart`, `orders`, or login history).
  - **Level 2 Hardened Flow:**
    1. Input Guardrail validation before the agent runs.
    2. AI Gateway with primary + backup LLM failover for uninterrupted uptime.
    3. Output Guardrail validation before returning results to the client UI.
    4. Step-by-step full-workflow observability and logging (tokens, cost, reasoning, DB queries).
    5. Mandatory Online & Offline Evaluations before shipping.
- **Integration Strategy with Legacy System:**
  - Non-invasive integration: add AI chatbot API routes and corner chat widget across store pages without altering core legacy cart/order/auth workflows.
- **Client Proposal Highlights & Guarantees:**
  - **Value Proposition:** "Customers ask in plain English, your catalog answers" — replaces multi-step manual filtering/sorting/scrolling with one-shot conversational queries (e.g., `"blue shirt under 2000 for men"`).
  - **Trust & Safety Guarantees:** Dual input/output checks, strict read-only DB access (never write/update/delete), database-grounded responses (no fabricated catalog items), fault-tolerant backup LLM, and transparent governance (no black box).
  - **Estimated Cost Tiers (Production Projection):**
    - Prototype phase: `~$1–$2` (local dev remains `$0` using free-tier services)
    - Launch (`~10k chats/month`): `~$5 AI + ~$3 extra compute + $0 monitoring`
    - Busy scale (`~50k chats/month`): `~$25 AI + ~$20 extra compute + $0–$50 monitoring` (`~$95–$100/month` ceiling)
  - **Proposed Rollout Cadence:** 2 weeks Discovery -> 2 weeks POC -> 2 weeks Production Integration.
- **POC Success Metrics:**
  - Accurate conversion of unstructured queries (category, gender, price ceiling, season/attributes) into read-only MongoDB filters.
  - 100% enforcement of read-only catalog scope (zero writes, zero leakage of `users`/`orders`/`is_admin`).
  - Input/output guardrails blocking prompt injections, jailbreaks, and off-topic requests.
  - Automated offline and online evaluation baselines passing prior to integration.

## 4. Legacy System Exploration Notes
- **FDE Execution Sequence:**
  1. Understand and run the non-AI legacy codebase locally to verify baseline behavior.
  2. Develop the AI Proof of Concept (POC) and verify against evaluation baselines.
  3. Proceed to production integration with the legacy system.
- **Entry Points / Tech Stack:**
  - `legacy_system/main.py` — Single-process FastAPI monolith on port `8000` mounting both `read_router` and `write_router` from `backend/routes/*.py`, plus serving static vanilla JS/CSS `Frontend/` via `StaticFiles(html=True)`.
  - Dependencies (`requirements.txt`): `fastapi`, `uvicorn`, `python-multipart`, `pydantic`, `pydantic-settings`, `pymongo`, `bcrypt`, `google-auth`, `requests`, `openpyxl`.
  - Deployment files in legacy baseline: `Dockerfile` (`python:3.11-slim`), `cloudbuild.yaml` (Artifact Registry + Cloud Run).
- **Database / Storage Schema (`ecommerce_db` in MongoDB):**
  - `users`: `username` (unique index), `email` (unique index, lowercased), `password_hash` (`bcrypt` or `None` for Google accounts), optional `is_admin` (`bool`), `avatar_data` + `avatar_content_type` (base64), `auth_provider`.
  - `products`: `name`, `description`, `price` (`int`), `category` (`men` / `women` / `kids`), `size` (`list[str]`), `color` (`list[str]`), `image_data` + `image_content_type` (base64 for multipart uploads) OR `image` (URL for bulk JSON). Responses convert `_id` -> `id` and resolve uploaded images to `/products/{id}/image`.
  - `cart`: `user_email`, `product_name`, `quantity` (increments quantity on duplicate product).
  - `orders`: `user_email`, `product_name`, `quantity`, `price`, `created_at` (ISO UTC timestamp).
- **API Hooks / Endpoints:**
  - Config: `GET /config` -> `{"ingestion_base_url": ""}`
  - Products: `GET /products` (`category`, `min_price`, `max_price`), `GET /products/{id}`, `GET /products/{id}/image`; Admin-only (`X-User-Email` + `is_admin`): `POST /products`, `PUT /products/{id}`, `DELETE /products`, `DELETE /products/{id}`, `POST /products/bulk`, `POST /products/bulk-upload` (`.xlsx` + `.zip`).
  - Cart & Orders: `POST /cart/add`, `GET /cart/{user_email}`, `DELETE /cart/{user_email}`, `POST /orders`, `GET /orders/{user_email}`.
  - Auth & Profile: `GET /auth/is-admin`, `POST /auth/register`, `POST /auth/login`, `GET /auth/google-client-id`, `POST /auth/google`, `GET /auth/profile`, `PUT /auth/profile`, `POST /auth/avatar`, `DELETE /auth/account`.
- **Known Limitations or Edge Cases:**
  1. **No Session Tokens / Header-Trust Auth:** Identity uses client-stored email in `localStorage` (`guest_<id>@luxe.com` for guests); admin check trusts `X-User-Email` (`require_admin`) without JWT/session verification.
  2. **Base64 Image Blobs in MongoDB:** Product photos and avatars are stored inline as base64 in MongoDB; AI responses must reference `/products/{id}/image` or URLs via `resolve_image_field` rather than returning raw base64 bytes.
  3. **Limited Legacy Filtering:** `GET /products` only supports exact case-insensitive `category` and `min_price`/`max_price` — no filtering by `color`, `size`, `description` keywords, or natural-language intent.
  4. **Shared Read/Write DB Handle:** `backend/database.py` exposes all 4 collections under one `MongoClient`; the new AI layer must strictly isolate chatbot access to read-only `products` queries.
  5. **Region Alignment & Latency:** MongoDB and compute should share the same deployment region in cloud setups to minimize network RTT.
  6. **No Automated Legacy Tests:** No test suite ships with the legacy baseline; unit and integration tests with in-memory collection fakes are maintained under `tests/`.
