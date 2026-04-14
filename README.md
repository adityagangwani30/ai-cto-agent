# AI CTO Agent Monorepo

End-to-end DevOps intelligence platform with:

- A Next.js frontend with authenticated dashboard and API routes
- Python AI CTO analysis pipeline (repository + CI + knowledge-graph aware chat)
- Cost advisor module
- Optional Node services for webhook automation and integrations

## Architecture

### Frontend and App API

- `frontend/`: Next.js app (App Router)
- `frontend/app/api/*`: server routes used by the website
- `frontend/lib/server/*`: server-side integrations (GitHub API, AI CTO bridge, cost advisor, DB storage)

### AI and Python Services

- `ai_cto/`: FastAPI AI CTO service and local runners
  - `ai_cto/server.py`: REST API (`/chat`, `/analyze`, `/analyze-pipeline`)
  - `ai_cto/analysis_pipeline.py`: repo + workflow analysis orchestration
  - `ai_cto/chat_service.py`: knowledge-graph grounded chat logic
- `cost_advisor_module/`: Cost optimization advisor service and local runner
- `core/`: additional FastAPI APIs for AWS cost, monitoring, and dashboard aggregation

### Node Services

- `agent-service/`: AI error analyzer service
- `pipeline-service/`: Sentry webhook receiver and orchestration pipeline
- `github-integration/`: GitHub integration service (TypeScript)
- `pre-deploy-war-room/`: deployment risk analysis and Slack briefing

## Data Flow

1. User authenticates in frontend (Better Auth + GitHub OAuth).
2. Frontend API route calls GitHub APIs to list repositories.
3. Repository analysis route calls AI CTO service (`AI_CTO_URL`) when available.
4. If AI CTO service is unavailable:
   - Local development: route falls back to local Python runner.
   - Serverless/Vercel: route falls back to heuristic TypeScript analysis (no local Python dependency).
5. Results are persisted in SQLite and Neo4j-backed knowledge graph helpers.
6. Chatbot route uses AI CTO chat endpoint, then local fallback, then knowledge-graph heuristic fallback.
7. Cost advisor route calls `COST_ADVISOR_URL`, then local runner, then serverless-safe heuristic fallback.

## Prerequisites

- Node.js 20+
- npm 10+
- Python 3.11+ (tested with 3.13)
- Optional: Neo4j local instance

## Environment Setup

Copy env templates:

1. Root env:
   - Copy `.env.example` to `.env`
2. Frontend env:
   - Copy `frontend/.env.example` to `frontend/.env.local`
3. Optional service envs:
   - `agent-service/.env.example`
   - `pipeline-service/.env.example`
   - `github-integration/.env.example`
   - `pre-deploy-war-room/.env.example`
   - `ai_cto/.env.example`
   - `cost_advisor_module/.env.example`

Required core variables:

- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_TOKEN` (for analysis access)

Optional AI provider keys:

- `NVIDIA_API_KEY`
- `GEMINI_API_KEY`

Without AI keys, the system still works using built-in fallback logic.

## Install Dependencies

From repository root:

```bash
npm run setup
```

This single command installs all Node.js dependencies across services and Python dependencies from both:

- `requirements.txt`
- `cost_advisor_module/requirements.txt`

## Run Locally

### One command (development)

```bash
npm run dev
```

This starts all core services together:

- Frontend (Next.js)
- AI CTO API (FastAPI)
- Cost Advisor API (FastAPI)
- Agent service
- Pipeline service
- GitHub integration service
- Pre-deploy war room service

Default ports:

- Frontend: `3000`
- AI CTO: `8081`
- Cost Advisor: `8000`
- Agent: `4000`
- Pipeline: `3002`
- GitHub integration: `4004`
- War room: `3001`

## Production Mode

### Build everything

```bash
npm run build
```

### Start everything

```bash
npm run start
```

## Optional Single-Service Commands

```bash
npm run dev:frontend
npm run dev:agent-service
npm run dev:pipeline-service
npm run dev:github-integration
npm run dev:war-room
```

## Verified Status

- Frontend production build passes (`frontend`)
- AI CTO FastAPI health endpoint responds (`/health`)
- `agent-service` starts and listens on `:4000`
- `pipeline-service` starts and listens on `:3002`
- `github-integration` TypeScript build passes
- `pre-deploy-war-room` starts and listens on `:3001`

## Vercel Deployment

### Recommended Model

Deploy `frontend/` as the main Vercel app.

Set Vercel environment variables:

- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL` (your deployed domain)
- `NEXT_PUBLIC_BETTER_AUTH_URL` (your deployed domain)
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_TOKEN` (optional, used by fallback analysis)
- `AI_CTO_URL` (optional remote AI CTO backend URL)
- `COST_ADVISOR_URL` (optional remote cost advisor backend URL)
- `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` (if using Neo4j)

### Behavior on Vercel

- If `AI_CTO_URL` / `COST_ADVISOR_URL` are reachable, frontend uses them.
- If they are not reachable, the app now uses serverless-safe heuristic fallbacks.
- No manual local backend process is required for website operation.

## Manual Steps That Cannot Be Fully Automated

1. Create a GitHub OAuth app and set:
  - `GITHUB_CLIENT_ID`
  - `GITHUB_CLIENT_SECRET`
2. Provide real webhook and API secrets:
  - `SLACK_WEBHOOK_URL`
  - `SENTRY_WEBHOOK_SECRET`
  - `AGENT_API_KEY`
3. (Optional) Configure production AI providers for richer outputs:
  - `NVIDIA_API_KEY`
  - `GEMINI_API_KEY`
4. (Optional) Configure Neo4j credentials if graph persistence is required.

## Troubleshooting

- `Cannot find module 'dotenv'` in sub-services:
  - Run `npm install` inside that service or `npm run setup` at root.
- GitHub 401/404 in API routes:
  - Re-authenticate GitHub OAuth or refresh token values.
- AI service unreachable:
  - Set `AI_CTO_URL` to a reachable backend or rely on fallback mode.
- Cost advisor unreachable:
  - Set `COST_ADVISOR_URL` or use fallback mode.
