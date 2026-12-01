# Deployment & Operations Guide

Containerization and local/cloud operations guide for the unified LUXE Store & AI Concierge (`src.main:app`).

---

## 1. Container Architecture

- **Multi-stage `Dockerfile` (`python:3.12-slim`):**
  - `builder` stage compiles dependencies into `/opt/venv` without shipping build caches.
  - `runtime` stage runs as a non-root user (`appuser`), copies only `src/` and `frontend/`, exposes `PORT` (default `8000`), and defines a native `HEALTHCHECK` against `/health`.
- **`.dockerignore`:** Excludes `.env`, `.venv/`, `tests/`, `docs/`, `legacy_system/`, and reference materials so secrets and dev artifacts never enter the image.
- **`docker-compose.yml`:**
  - `app`: runs the unified store + AI Concierge injecting runtime secrets via `.env`.
  - `mongodb` (optional `local-db` profile): spins up a local `mongo:7` instance if running completely offline without MongoDB Atlas.

---

## 2. Running Locally with Docker

```bash
# Build and start using MongoDB Atlas from .env
docker compose up --build -d

# Verify container health
docker compose ps
curl http://localhost:8000/health

# View logs or stop
docker compose logs -f app
docker compose down
```

To run completely offline with a local MongoDB container instead of Atlas (override `MONGODB_URI=mongodb://mongodb:27017` in `.env`):

```bash
docker compose --profile local-db up --build -d
```

---

## 3. Cloud Run / PaaS Portability

The `Dockerfile` binds `0.0.0.0:${PORT:-8000}` and relies exclusively on environment variables (`MONGODB_URI`, `GROQ_API_KEY`, `LANGSMITH_API_KEY`, etc.), making the exact same image portable to any container host (Google Cloud Run, Render, Railway, Fly.io) with zero code changes:

```bash
# Example container build & deploy pattern (when a cloud project is configured)
docker build -t luxe-ai-store:latest .
docker run -d --name luxe-ai-store -p 8000:8000 --env-file .env luxe-ai-store:latest
```
