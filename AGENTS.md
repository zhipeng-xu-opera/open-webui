# Open WebUI — AGENTS.md

## Architecture

- **Frontend**: Svelte 5 + SvelteKit + TypeScript + Vite + Tailwind CSS v4. Static SPA build output to `build/`, served by the backend at runtime.
- **Backend**: Python **3.11–3.12** + FastAPI + SQLAlchemy (async) + Peewee (legacy). Uvicorn on port 8080.
- **Dual ORM**: SQLAlchemy is the primary ORM for newer code. Peewee still used in some legacy modules. When adding DB code, prefer SQLAlchemy async patterns.
- **Config storage**: Runtime config lives in the DB (`PersistentConfig` descriptor in `backend/open_webui/config.py`), not flat files. The old `config.json` is auto-migrated on startup.
- **Static serve**: Frontend `build/` is served by FastAPI's `SPAStaticFiles` middleware — no reverse proxy needed in production. The backend and frontend share the same origin.
- **Real-time**: Socket.IO (`python-socketio` / `socket.io-client`) for live updates.

## Key files

| File | Purpose |
|---|---|
| `backend/open_webui/main.py` | FastAPI app, lifespan, middleware, router mounting |
| `backend/open_webui/env.py` | All env vars (1086 lines), DB init, device detection |
| `backend/open_webui/config.py` | PersistentConfig descriptor + Config model + DEFAULT_RAG_TEMPLATE |
| `src/lib/utils/marked/citation-extension.ts` | Custom marked.js inline extension that parses `[source:N]` citations |
| `src/lib/apis/` | Frontend API client modules (mirror backend routers 1:1) |
| `src/lib/stores/index.ts` | Centralized Svelte 5 stores |
| `hatch_build.py` | Build hook: auto-runs `npm install && npm run build` during wheel packaging |

## Commands

### Frontend

```bash
npm run dev              # Start Vite dev server (requires pyodide:fetch first — it's chained)
npm run build            # Production build
npm run check            # Svelte type-checking (svelte-check)
npm run lint             # eslint + svelte-check + pylint (runs all three)
npm run lint:frontend    # eslint only
npm run lint:types       # svelte-check only
npm run lint:backend     # pylint backend/ only
npm run format           # Prettier (JS/TS/Svelte/CSS/MD/HTML/JSON)
npm run format:backend   # Ruff format (Python)
npm run test:frontend    # Vitest (--passWithNoTests — no tests exist yet)
npm run cy:open          # Cypress e2e (needs backend running on :8080)
```

### Backend

```bash
# Install backend deps
pip install -r backend/requirements.txt

# Or with uv (used in Docker):
uv pip install --system -r backend/requirements.txt

# Run directly
uvicorn open_webui.main:app --host 0.0.0.0 --port 8080

# Pre-commit
pre-commit run --all-files
```

### Lint/Format pipeline (CI order)

```
format → lint:frontend + lint:types + lint:backend → test:frontend
```

## Environment

- `.env` file is loaded from the project root by `backend/open_webui/env.py` via python-dotenv.
- No `.env` is committed; use `.env.example` as a template.
- Key env vars: `WEBUI_SECRET_KEY`, `DATABASE_URL` (defaults to SQLite), `OLLAMA_BASE_URL`, `OPENAI_API_KEY`, `ENV` (prod/dev), `WEBUI_AUTH`, `DATA_DIR`.
- `DOCKER=true` changes runtime behavior (directory paths, log format). Set when running in Docker.

## Constraints

- **Node**: 18.13.0 ≤ 22.x.x (enforced in package.json `engines`)
- **Python**: 3.11 ≤ 3.13.0a1
- **SvelteKit adapter**: static (`@sveltejs/adapter-static`) — no SSR, no server-side rendering. All routing is client-side.
- `npm run pyodide:fetch` **must** run before `dev` or `build` (it downloads Pyodide packages). The `dev` and `build` scripts chain it automatically.
- Ruff config: line-length 120, single quotes, rules `E,F,W,I,UP,C90,Q,ICN`.
- Prettier: tabs, single quotes, no trailing commas, print-width 100.

## Testing notes

- Backend tests use `pytest-asyncio`. Run with `pytest backend/open_webui/test/`.
- Frontend vitest currently has no tests (`--passWithNoTests`). Add tests under `src/` with `.test.ts` suffix.
- Cypress e2e requires the full app running (`npm run build` + backend on `localhost:8080`).
- CI lint/format workflows are in `.github/workflows/`: `format-build-frontend.yaml`, `format-backend.yaml`. Lint and codespell workflows are **disabled** on CI but can be run locally.

## Development workflow

1. **Full-stack dev**: Start the backend on port 8080 (`uvicorn open_webui.main:app --reload`), then start the Vite dev server separately. The Vite dev server proxies API calls to the backend.
2. **Frontend-only**: `npm run dev` + a running backend instance.
3. **Docker**: `docker compose up -d --build` (uses the Makefile).
4. **When adding a new API endpoint**: Create a router in `backend/open_webui/routers/`, register it in `main.py`, and add the corresponding client module in `src/lib/apis/`.
5. **Migrations**: Alembic auto-runs on startup if `ENABLE_DB_MIGRATIONS=true` (default). Migration files live in `backend/open_webui/internal/migrations/`.

## ai-workspace

- `ai-workspace/` is a gitignored directory for AI-generated plans, notes, designs, and working documents. It is not part of the project build or deployment.
- When generating implementation plans or design documents, write them here rather than in the project root.
- This directory is local-only and never committed.

## RAG citations

- RAG inline citations use `[source:N]` format (e.g., `[source:1]`). The frontend parses these into clickable source buttons.
- **`citation-extension.ts`** (`src/lib/utils/marked/citation-extension.ts`) — custom marked.js tokenizer that matches `[source:N]` patterns. Does NOT match bare `[N]` (to avoid collision with academic references).
- **`DEFAULT_RAG_TEMPLATE`** (`backend/open_webui/config.py:3104`) — the default prompt instructing the LLM to use `[source:id]` format.
- **`rag_template()`** (`backend/open_webui/utils/task.py:261`) — substitutes `{{CONTEXT}}` placeholder with `<source>` tags at runtime.
- `RAG_TEMPLATE` is a **global admin setting** (stored via `PersistentConfig` in DB), configurable in Admin Panel > Settings > Documents. Applies to all users.

## Deployment notes

- Docker build may fail in China due to HuggingFace being unreachable during Python model pre-download step. Use `--build-arg USE_SLIM=true` to skip model pre-download (models download at runtime instead).
- Recommended build command: `sudo docker build --network host -t open-webui:local .` (or add `--build-arg USE_SLIM=true` if HuggingFace is blocked).
