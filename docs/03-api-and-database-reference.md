# API & Database Reference

Complete reference for the unified FastAPI monolith (`src/main.py`) and MongoDB collections (`ecommerce_db`).

---

## 1. MongoDB Data Model (`ecommerce_db`)

| Collection | Purpose | Store Backend Access | AI Concierge Access |
| :--- | :--- | :--- | :--- |
| `products` | Clothing catalog (`name`, `description`, `price`, `category`, `size`, `color`, `image_data` / `image`) | Read & Admin Write | **Read-Only** (`read_only_find_products`, `limit <= 20`, excludes `image_data`) |
| `users` | Accounts (`username`, `email`, `password_hash`, optional `is_admin`, `avatar_data`) | Read & Write | **None** |
| `cart` | Active user cart items (`user_email`, `product_name`, `quantity`) | Read & Write | **None** |
| `orders` | Placed order line items (`user_email`, `product_name`, `quantity`, `price`, `created_at`) | Read & Write | **None** |

### Catalog Query Normalization (`src/utils/mongo.py`)
- `category`: exact case-insensitive regex (`^women$` matches both `Women` and `women`).
- `color`: substring case-insensitive regex (`Blue` matches both `Blue` and `Navy Blue`).
- `size`: exact case-insensitive regex.
- `keyword`: `$or` substring search across `name` and `description`.
- `price`: numeric `$gte` / `$lte` bounds (`min_price`, `max_price`).
- `image`: normalized via `resolve_product_image_url` to `/products/{id}/image` (or external HTTP URL) so base64 payloads never enter LLM context.

### Atlas DNS Resilience (`src/database.py`)
- When connecting via `mongodb+srv://`, `_ensure_reliable_srv_dns()` appends public fallback resolvers (`8.8.8.8`, `1.1.1.1`) to `dnspython` to prevent intermittent local ISP SRV resolution timeouts.

---

## 2. Unified FastAPI Endpoints (`src/main.py`)

### AI Concierge & Operations
| Method | Path | Request / Query | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | — | `{"status": "ok", "environment", "model", "langsmith_tracing"}` |
| `POST` | `/chat` | `ChatRequest` (`message`, `session_id`) | `ChatResponse` (`reply`, `products`, `blocked`, `block_reason`, `model_used`, `session_id`, `run_id`, `eval_passed`) |
| `GET` | `/config` | — | `{"ingestion_base_url": ""}` |

### Storefront Catalog, Cart, Orders & Auth (`src/store/routes/`)
| Domain | Endpoints |
| :--- | :--- |
| **Products** | `GET /products` (`category`, `min_price`, `max_price`), `GET /products/{id}`, `GET /products/{id}/image` |
| **Admin Products** | `POST /products`, `PUT /products/{id}`, `DELETE /products`, `DELETE /products/{id}`, `POST /products/bulk`, `POST /products/bulk-upload` (`.xlsx` + `.zip`, guarded by `X-User-Email` + `is_admin`) |
| **Cart** | `POST /cart/add`, `GET /cart/{user_email}`, `DELETE /cart/{user_email}` |
| **Orders** | `POST /orders`, `GET /orders/{user_email}` |
| **Auth & Profile** | `GET /auth/is-admin`, `POST /auth/register`, `POST /auth/login`, `GET /auth/google-client-id`, `POST /auth/google`, `GET /auth/profile`, `PUT /auth/profile`, `POST /auth/avatar`, `DELETE /auth/account` |

### Storefront UI (`frontend/`)
- Mounted at `/` via `StaticFiles(html=True)`.
- Displays prices in `EGP` and mounts the floating corner concierge (`frontend/src/components/ChatWidget.js`) on every route with direct **View** and **Add to Cart** actions.
