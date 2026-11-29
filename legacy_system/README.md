# LUXE Legacy E-Commerce Store (Baseline)

Baseline e-commerce storefront (non-AI). Kept isolated inside `legacy_system/` so its endpoints, MongoDB schemas, and vanilla-JS frontend contracts are preserved as the reference baseline before AI integration in `src/`.

## Stack

- **Frontend:** Vanilla HTML, CSS, and JavaScript (`Frontend/`), served statically at `/`
- **Backend:** FastAPI (`main.py` + `backend/`) on port `8000`
- **Database:** MongoDB (`ecommerce_db` with `products`, `users`, `cart`, `orders` collections)

## Quick Start (Local, Zero-Cost)

1. Start a local MongoDB instance (via Docker, no cloud billing required):

```bash
docker run -d --name luxe-mongo -p 27017:27017 mongo:7
```

2. Configure environment variables inside `legacy_system/.env`:

```bash
cp .env.example .env
# Set MONGO_URI="mongodb://localhost:27017"
```

3. Install dependencies and run the FastAPI monolith:

```bash
uv venv ../.venv
../.venv/Scripts/activate
uv pip install -r requirements.txt
python main.py
```

4. Open <http://localhost:8000> for the storefront and <http://localhost:8000/docs> for the OpenAPI specification.
