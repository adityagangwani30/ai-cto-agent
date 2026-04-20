# 🤖 AI CTO Agent

> **An end-to-end AI-powered DevOps intelligence platform** — analyze repositories, audit CI/CD pipelines, get cost optimization advice, detect runtime errors, and receive pre-deployment risk briefings — all from a single unified dashboard.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.11+-green?logo=fastapi)](https://fastapi.tiangolo.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Architecture](#-architecture)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Setup Instructions](#-setup-instructions)
- [Environment Variables](#-environment-variables)
- [Usage](#-usage)
- [API Documentation](#-api-documentation)
- [Deployment](#-deployment)
- [Troubleshooting](#-troubleshooting)
- [Future Improvements](#-future-improvements)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🔍 Overview

**AI CTO Agent** is a monorepo-based DevOps automation platform that acts as an intelligent engineering assistant for software teams. It connects directly to your GitHub repositories, analyzes your codebase, CI/CD workflows, and runtime errors — then delivers actionable intelligence through an elegant, authenticated dashboard.

### Problem It Solves

Modern engineering teams are overwhelmed with alerts, failing pipelines, inefficient cloud spending, and risky deployments. There is no single tool that aggregates all of this intelligence in one place. **AI CTO Agent** fills that gap by:

- Providing **AI-powered repository analysis** (summary, strengths, concerns, recommendations).
- Detecting **CI/CD anti-patterns** and suggesting improvements automatically.
- Receiving **Sentry error webhooks** and using an LLM to generate human-readable root-cause summaries delivered to Slack.
- Offering **FinOps-style cost optimization advice** powered by Google Gemini.
- Running **pre-deployment risk assessments** before you push to production.
- Commenting on **GitHub pull requests** with automated workflow analysis.

### Why It Is Useful

- **For Developers**: Instant, AI-backed feedback on repository health and CI pipeline quality.
- **For Team Leads**: Centralized visibility into errors, cost, and deployment risk.
- **For Organizations**: Reduce mean-time-to-resolution (MTTR) through proactive alerting and automated analysis.

---

## 🏗 Architecture

The platform is a **polyglot monorepo** composed of seven independently runnable services, orchestrated by a root-level Node.js orchestrator.

```
                        ┌─────────────────────────────────────────┐
                        │             USERS (Browser)              │
                        └──────────────────┬──────────────────────┘
                                           │ HTTPS
                        ┌──────────────────▼──────────────────────┐
                        │         Frontend  (Next.js :3000)        │
                        │  App Router  │  Better Auth  │  SQLite   │
                        └──┬──────┬───┴──────┬─────────┬──────────┘
                           │      │          │         │
             ┌─────────────▼──┐  ┌▼──────────▼──┐   ┌─▼──────────────────┐
             │  AI CTO Service │  │ Cost Advisor  │   │  Agent Service     │
             │  FastAPI :8081  │  │ FastAPI :8000 │   │  Express :4000     │
             │  (LLM Analysis) │  │  (Gemini AI)  │   │  (Error Analysis)  │
             └─────────────────┘  └───────────────┘   └────────────────────┘
                                                                │
             ┌──────────────────┐  ┌──────────────────┐    ┌───▼──────────────────┐
             │ Pipeline Service │  │  GitHub           │    │  Pre-Deploy War Room  │
             │ Express  :3002   │  │  Integration      │    │  Node.js  :3001       │
             │ (Sentry Webhooks)│  │  TS  :4004        │    │  (Risk Assessments)   │
             └────────┬─────────┘  └──────────────────┘    └──────────────────────┘
                      │
             ┌────────▼────────┐
             │   Slack Alerts  │
             └─────────────────┘
```

### Data Flow

1. **User authenticates** via GitHub OAuth (Better Auth) on the Next.js frontend.
2. **Frontend API routes** call the GitHub API to list the user's repositories.
3. **Repository analysis** is requested: the Next.js route calls the AI CTO service (`AI_CTO_URL`).
   - If the service is live → AI-backed LLM summary is returned.
   - If the service is unavailable (e.g., Vercel cold) → a heuristic TypeScript fallback runs automatically.
4. **Analysis results** are persisted to a local SQLite database and optionally to a **Neo4j knowledge graph**.
5. **Chatbot** on the dashboard queries the AI CTO `/chat` endpoint with knowledge-graph context grounding.
6. **Sentry webhooks** arrive at the pipeline service, are parsed, passed to the agent service for LLM-based root-cause analysis, and the result is posted to Slack.
7. **GitHub PRs** trigger the GitHub integration service, which posts automated workflow improvement suggestions as PR comments.
8. **Pre-deployment risk assessments** are generated on demand by the war room service based on deployment history, system metrics, and time-of-day scoring.

---

## ✨ Features

### 🔬 AI-Powered Repository Analysis
- Fetches repository metadata, README, open issues, language breakdown, and GitHub Actions workflows.
- Passes all data to an LLM (NVIDIA NIM or Google Gemini) to generate: Summary, Strengths, Concerns, and Recommendations.
- Gracefully falls back to deterministic heuristic analysis when no API key is provided.

### 💬 Knowledge-Graph-Grounded Chatbot
- Interactive chat interface to ask questions about any analyzed repository.
- Uses a **Neo4j knowledge graph** as the source of truth, injected as system context before each LLM call.
- Supports streaming responses (`/v1/chat/completions` SSE endpoint).

### 🔁 CI/CD Workflow Auditing
- Fetches all `.github/workflows` YAML files and runs a multi-step analysis pipeline.
- Detects missing dependency caching, non-pinned runner images, and other anti-patterns.
- Suggests actionable improvements.

### 💰 FinOps Cost Optimization Advisor
- Accepts repository cost metrics (compute, storage, egress) as a POST payload.
- Calls Google Gemini to generate a business-focused cost optimization report.
- Includes a sample metrics endpoint for out-of-the-box demonstration.

### 🚨 Sentry Error Intelligence
- Webhook receiver validates Sentry HMAC signatures and filters by severity (`error`, `fatal`, `critical`) and environment.
- Parsed error payloads (title, culprit, stack frames, affected users) are sent to Claude (Anthropic) for root-cause analysis.
- Falls back gracefully to a deterministic rule-based analyzer (no API key required).
- Final human-readable summary is posted to Slack.

### 🔀 GitHub PR Review Bot
- Listens for `pull_request` events (opened, reopened, synchronize).
- Verifies webhook signatures with `HMAC-SHA256`.
- Analyzes changed `.github/workflows` files and posts inline suggestions as PR comments.
- Optionally generates AI-powered PR summaries using Gemini.

### 🛡 Pre-Deployment War Room
- Calculates a risk score (0–100) based on: recent failure history, current CPU/memory metrics, time-of-day (peak hours), and open PR count.
- Returns RISK LEVEL (`LOW`, `MEDIUM`, `HIGH`) with reasons and a deployment recommendation.
- Sends a pre-deploy Slack briefing summary.

### 📊 Analytics Dashboard
- Aggregates data from all services into a single authenticated Next.js dashboard.
- Displays repositories, pipeline health, integrations, knowledge graph visualization, and cost analytics.

---

## 🧰 Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| **Next.js 16** (App Router) | Full-stack React framework |
| **React 19** | UI component library |
| **TypeScript 5.7** | Type safety |
| **TailwindCSS 4** | Utility-first styling |
| **Radix UI** | Accessible, unstyled component primitives |
| **Better Auth** | Authentication (GitHub OAuth) |
| **better-sqlite3** | Local SQLite persistence |
| **Drizzle ORM** | Type-safe database client |
| **TanStack Query** | Server-state management |
| **neo4j-driver** | Knowledge graph read/write |
| **react-markdown** | Markdown rendering for AI responses |

### AI & Python Backend
| Technology | Purpose |
|---|---|
| **FastAPI** | Python REST API framework |
| **Uvicorn** | ASGI server |
| **OpenAI SDK** | Unified LLM client (NVIDIA NIM endpoint compatible) |
| **Google Generative AI (Gemini)** | Cost advisor analysis |
| **Pydantic** | Schema validation |
| **boto3** | AWS integrations |

### Node.js Services
| Technology | Purpose |
|---|---|
| **Express.js** | HTTP service layer |
| **Anthropic SDK** | Claude for error analysis |
| **@octokit/rest** | GitHub API client |
| **HMAC-SHA256 / crypto** | Webhook signature verification |

### Infrastructure & Data
| Technology | Purpose |
|---|---|
| **Neo4j** | Knowledge graph database (optional) |
| **SQLite** | Frontend session and analysis persistence |
| **Docker** | Container support for Node services |

---

## 📁 Project Structure

```
ai-cto-agent/
├── frontend/                  # Next.js 16 web application
│   ├── app/
│   │   ├── api/               # Backend API routes (Next.js Route Handlers)
│   │   │   ├── auth/          # Better Auth session endpoints
│   │   │   ├── chatbot/       # Proxies to AI CTO chat service
│   │   │   ├── repositories/  # GitHub repository listing & analysis trigger
│   │   │   ├── dashboard/     # Aggregated analytics data
│   │   │   ├── knowledge-graph/ # Neo4j graph data endpoints
│   │   │   ├── cve/           # Vulnerability data endpoints
│   │   │   └── orgs/          # GitHub organization listing
│   │   ├── dashboard/         # Authenticated dashboard pages
│   │   │   ├── page.tsx       # Main dashboard with repo cards
│   │   │   ├── repositories/  # Repository detail view
│   │   │   ├── chatbot/       # Chat interface
│   │   │   ├── analytics/     # Cost & pipeline analytics
│   │   │   ├── knowledge-graph/ # Knowledge graph visualizer
│   │   │   ├── pipelines/     # CI/CD pipeline view
│   │   │   ├── integrations/  # Service integrations management
│   │   │   └── settings/      # User settings
│   │   ├── login/             # GitHub OAuth login page
│   │   └── page.tsx           # Public landing page
│   ├── components/            # Reusable UI components
│   ├── lib/
│   │   └── server/            # Server-side integration bridges
│   └── sqlite.db              # Local SQLite database (auto-created)
│
├── ai_cto/                    # Python AI CTO analysis service
│   ├── server.py              # FastAPI app (:8081)
│   ├── analysis_pipeline.py   # Repo + workflow analysis orchestration
│   ├── chat_service.py        # Knowledge-graph-grounded chat logic
│   ├── knowledge_graph_tools.py # Neo4j read/query utilities
│   ├── llm.py                 # Unified LLM client (OpenAI-compatible)
│   ├── config.py              # Environment variable configuration
│   ├── agent.py               # LangGraph-style agent runner
│   ├── planner.py             # Task planning logic
│   ├── cli.py                 # CLI interface for local runs
│   └── actions/               # Modular action steps (GitHub, DevOps, KG)
│
├── cost_advisor_module/       # Python cost optimization service
│   ├── main.py                # FastAPI app (:8000)
│   ├── service.py             # Gemini-backed advice generation
│   ├── models.py              # Pydantic request/response schemas
│   ├── config.py              # Configuration
│   └── local_runner.py        # CLI for local/offline runs
│
├── core/                      # Shared Python utilities
│   ├── api/main.py            # Additional FastAPI endpoints (AWS, monitoring)
│   ├── graph_orchestrator.py  # Neo4j orchestration and analysis coordinator
│   ├── aws/                   # AWS cost and resource utilities
│   ├── monitoring/            # Log analysis and alerting
│   ├── dashboard/             # Dashboard data aggregators
│   └── utils/                 # Shared helper utilities
│
├── agent-service/             # Node.js AI error analyzer
│   └── src/
│       ├── server.js          # Express app (:4000)
│       └── analyzer.js        # Claude/rule-based error analysis
│
├── pipeline-service/          # Node.js Sentry webhook receiver
│   ├── server.js              # Express app (:3002)
│   ├── webhook.js             # Webhook routing
│   ├── sentryParser.js        # Sentry payload parser
│   ├── sentryVerifier.js      # HMAC signature verifier
│   ├── agentClient.js         # Calls agent-service for analysis
│   └── slackClient.js         # Slack message formatting & delivery
│
├── github-integration/        # TypeScript GitHub webhook service
│   └── src/
│       ├── server.ts          # Express app (:4004)
│       ├── webhook.ts         # PR event handler
│       ├── analyzer.ts        # GitHub Actions workflow analyzer
│       ├── commenter.ts       # GitHub PR comment poster
│       └── ai-comment-generator.ts  # Gemini-backed PR summary
│
├── pre-deploy-war-room/       # Node.js pre-deployment risk assessor
│   ├── index.js               # Express app (:3001)
│   ├── riskAnalyzer.js        # Risk scoring engine
│   ├── slackNotifier.js       # Slack pre-deploy briefing
│   └── deployHistory.json     # Local deployment history store
│
├── scripts/                   # Orchestration scripts
│   ├── orchestrator.mjs       # Starts/stops all services concurrently
│   └── setup.mjs              # Installs all Node + Python dependencies
│
├── tests/                     # Integration and unit tests
├── requirements.txt           # Root Python dependencies
├── package.json               # Root scripts (setup, dev, build, start)
└── .env.example               # Template for all environment variables
```

---

## 🚀 Setup Instructions

### Prerequisites

Ensure the following are installed on your machine:

| Tool | Version |
|---|---|
| Node.js | `20+` |
| npm | `10+` |
| Python | `3.11+` (tested on 3.13) |
| Git | Any recent version |
| Neo4j *(optional)* | `5+` (local or AuraDB) |

---

### Step 1 — Clone the Repository

```bash
git clone https://github.com/your-username/ai-cto-agent.git
cd ai-cto-agent
```

---

### Step 2 — Configure Environment Variables

Copy the provided templates and fill in the required values:

```bash
# Root-level configuration (shared across all services)
cp .env.example .env

# Frontend-specific configuration
cp frontend/.env.example frontend/.env.local
```

> See the [Environment Variables](#-environment-variables) section for a full explanation of each variable.

You will need to create a **GitHub OAuth App**:
1. Go to [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers)
2. Click **New OAuth App**
3. Set **Authorization callback URL** to `http://localhost:3000/api/auth/callback/github`
4. Copy the `Client ID` and generate a `Client Secret`

---

### Step 3 — Install All Dependencies

A single command installs all Node.js dependencies (across all services) and Python dependencies:

```bash
npm run setup
```

This script runs:
- `npm install` in: `frontend/`, `agent-service/`, `pipeline-service/`, `github-integration/`, `pre-deploy-war-room/`
- `pip install -r requirements.txt`
- `pip install -r cost_advisor_module/requirements.txt`

---

### Step 4 — Run the Platform Locally

Start all services with a single command:

```bash
npm run dev
```

This concurrently starts:

| Service | URL |
|---|---|
| **Frontend** (Next.js) | http://localhost:3000 |
| **AI CTO API** (FastAPI) | http://localhost:8081 |
| **Cost Advisor API** (FastAPI) | http://localhost:8000 |
| **Agent Service** (Express) | http://localhost:4000 |
| **Pipeline Service** (Express) | http://localhost:3002 |
| **GitHub Integration** (TypeScript) | http://localhost:4004 |
| **Pre-Deploy War Room** (Node) | http://localhost:3001 |

Open your browser at **http://localhost:3000** and sign in with GitHub.

---

### Step 5 — (Optional) Start Individual Services

```bash
npm run dev:frontend           # Next.js only
npm run dev:agent-service      # Error analyzer only
npm run dev:pipeline-service   # Sentry webhook receiver only
npm run dev:github-integration # GitHub PR bot only
npm run dev:war-room           # Pre-deploy risk service only
```

---

## 🔑 Environment Variables

### Root `.env` (shared across all services)

#### Authentication (Required)

| Variable | Description | Example |
|---|---|---|
| `BETTER_AUTH_SECRET` | Long random secret for session signing | `openssl rand -base64 32` output |
| `BETTER_AUTH_URL` | Base URL of the frontend | `http://localhost:3000` |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | Public base URL (client-side) | `http://localhost:3000` |
| `GITHUB_CLIENT_ID` | GitHub OAuth App Client ID | `Ov23liXXXXXXXXXXXXXX` |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App Client Secret | `abc123...` |
| `GITHUB_TOKEN` | Personal Access Token for API analysis | `ghp_XXXXXXXXXXXXX` |

#### Webhooks & Integrations (Required in Production)

| Variable | Description |
|---|---|
| `AGENT_API_KEY` | Shared secret between pipeline-service and agent-service |
| `SENTRY_WEBHOOK_SECRET` | HMAC secret from your Sentry webhook configuration |
| `SLACK_WEBHOOK_URL` | Incoming Webhook URL from your Slack app |
| `GITHUB_WEBHOOK_SECRET` | HMAC secret from your GitHub webhook configuration |

#### AI Providers (Optional — fallbacks activate when not set)

| Variable | Description |
|---|---|
| `NVIDIA_API_KEY` | NVIDIA NIM API key for LLM inference |
| `GEMINI_API_KEY` | Google Gemini API key (cost advisor + PR bot) |
| `ANTHROPIC_API_KEY` | Anthropic Claude API key (error analysis) |

#### Service Ports

| Variable | Default | Service |
|---|---|---|
| `FRONTEND_PORT` | `3000` | Next.js frontend |
| `AI_CTO_PORT` | `8081` | AI CTO FastAPI |
| `COST_ADVISOR_PORT` | `8000` | Cost Advisor FastAPI |
| `AGENT_PORT` | `4000` | Agent Service |
| `PIPELINE_PORT` | `3002` | Pipeline Service |
| `GITHUB_INTEGRATION_PORT` | `4004` | GitHub Integration |
| `WAR_ROOM_PORT` | `3001` | Pre-Deploy War Room |

#### Service URL Wiring

| Variable | Default | Description |
|---|---|---|
| `AI_CTO_URL` | `http://127.0.0.1:8081` | Frontend calls this for AI analysis |
| `COST_ADVISOR_URL` | `http://127.0.0.1:8000` | Frontend calls this for cost advice |
| `AGENT_ENDPOINT` | `http://127.0.0.1:4000/handle-error` | Pipeline service calls this |

#### Graph Database (Optional)

| Variable | Default | Description |
|---|---|---|
| `NEO4J_URI` | `bolt://localhost:7687` | Neo4j connection URI |
| `NEO4J_USER` | `neo4j` | Neo4j username |
| `NEO4J_PASSWORD` | *(empty)* | Neo4j password |

#### Feature Knobs (Optional)

| Variable | Default | Description |
|---|---|---|
| `AGENT_MODE` | `llm` | `llm` (Claude) or `rule` (deterministic fallback) |
| `ALLOWED_LEVELS` | `error,fatal,critical` | Sentry severity levels to process |
| `SLACK_CHANNEL` | `#alerts` | Slack channel for alert delivery |
| `LOG_LEVEL` | `info` | Service logging verbosity |

---

### `frontend/.env.local`

```env
BETTER_AUTH_SECRET=replace-with-long-random-secret
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
GITHUB_CLIENT_ID=your-github-client-id
GITHUB_CLIENT_SECRET=your-github-client-secret

# Optional: point frontend to running AI/cost services
AI_CTO_URL=http://127.0.0.1:8081
COST_ADVISOR_URL=http://127.0.0.1:8000

# Optional: Neo4j for knowledge graph persistence
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=
```

---

## 📖 Usage

### Analyzing a Repository

1. Sign in at `http://localhost:3000` with your GitHub account.
2. The dashboard automatically lists your GitHub repositories.
3. Click **Analyze** on any repository card.
4. The system fetches metadata, README, open issues, and CI workflows, then displays an AI-powered report with:
   - **Summary** — What the project does.
   - **Strengths** — Positive signals detected.
   - **Concerns** — Potential issues.
   - **Recommendations** — Concrete next steps.

### Using the Chatbot

1. Navigate to **Dashboard → Chatbot**.
2. Ask natural-language questions about your repositories:
   - *"What are the main issues in my api-gateway repo?"*
   - *"Which workflows are missing caching?"*
   - *"What was the last recommendation for my frontend service?"*
3. The chatbot uses the Neo4j knowledge graph as context, giving grounded, accurate answers.

### Receiving Sentry Error Alerts

1. In your Sentry project settings, create an **Internal Integration** webhook.
2. Point the webhook URL to `https://your-domain.com/webhook/sentry` (pipeline-service endpoint).
3. Set `SENTRY_WEBHOOK_SECRET` to the signing secret generated by Sentry.
4. When errors trigger, the pipeline service validates the signature, parses the error, calls the agent service for AI analysis, and posts the result to your Slack channel.

### Pre-Deployment Risk Assessment

```bash
# From the war room service
curl -X POST http://localhost:3001/assess \
  -H "Content-Type: application/json" \
  -d '{"service": "api-gateway"}'
```

Response:
```json
{
  "score": 42,
  "level": "MEDIUM",
  "reasons": ["2 failures in the last 7 days for api-gateway", "Peak hours (IST): 10:00"],
  "recommendation": "Deploy after morning peak (after 11 AM)"
}
```

---

## 📡 API Documentation

### AI CTO Service (`http://localhost:8081`)

#### `GET /health`
Health check.
```json
{ "status": "ok" }
```

#### `POST /analyze`
Analyze a GitHub repository.
```json
// Request
{
  "repo": "owner/repository-name",
  "include_readme": true,
  "include_issues": true,
  "include_workflows": true,
  "github_token": "ghp_optional_override"
}

// Response
{
  "success": true,
  "repo": "owner/repository-name",
  "data": {
    "metadata": { "language": "TypeScript", "stars": 42 },
    "issues": [...],
    "issues_count": 5,
    "workflows": [...],
    "languages": { "TypeScript": 12345, "Python": 6789 },
    "structure": { "top_level_directories": ["src", "tests"] }
  },
  "analysis": "## Summary\n...\n## Strengths\n...",
  "error": null
}
```

#### `POST /analyze-pipeline`
Full combined analysis (repository + workflow CI audit).
```json
// Request
{ "repo": "owner/repository-name" }
```

#### `POST /chat`
Chat with knowledge-graph grounding.
```json
// Request
{
  "messages": [{ "role": "user", "content": "What are the biggest risks in my repo?" }],
  "system": "You are an expert CTO.",
  "temperature": 0.5,
  "max_tokens": 4096,
  "use_knowledge_graph_tool": true
}

// Response
{
  "message": "Based on the knowledge graph...",
  "used_tool": true,
  "fallback": false
}
```

#### `POST /v1/chat/completions`
Streaming SSE chat endpoint (OpenAI-compatible format).

---

### Cost Advisor Service (`http://localhost:8000`)

#### `GET /health`
```json
{ "status": "ok", "service": "cost-optimization-advisor", "gemini_api_key_configured": true }
```

#### `POST /advice`
Generate cost optimization recommendations.
```json
// Request
{
  "metrics": [
    { "repo": "api-service", "compute_cost": 240, "storage_cost": 45, "egress_cost": 12 }
  ]
}

// Response
{
  "provider": "google-gemini",
  "model": "gemini-pro",
  "repositories_analyzed": 1,
  "advice": "## Cost Analysis\n...\n## Recommendations\n..."
}
```

#### `POST /advice/sample`
Generate advice using built-in sample metrics (no payload required).

---

### Pipeline Service (`http://localhost:3002`)

#### `POST /webhook/sentry`
Sentry error webhook receiver. Validates HMAC signature, filters by severity/environment, and triggers end-to-end analysis → Slack delivery.

#### `GET /health`
```json
{ "status": "ok", "service": "pipeline-service" }
```

---

### Pre-Deploy War Room (`http://localhost:3001`)

#### `POST /assess`
```json
// Request
{ "service": "your-service-name" }

// Response
{
  "score": 72,
  "level": "HIGH",
  "reasons": ["3 failures in the last 7 days", "High resource usage: CPU 85%, Memory 78%"],
  "recommendation": "Consider deploying after 6 PM when traffic drops"
}
```

---

## ☁️ Deployment

### Recommended Architecture

| Service | Platform | Notes |
|---|---|---|
| **Frontend** | Vercel | Deploy `frontend/` directory directly |
| **AI CTO Service** | Render / Railway / Fly.io | Dockerize or use Python buildpack |
| **Cost Advisor** | Render / Railway / Fly.io | Dockerize or use Python buildpack |
| **Node Services** | Render / Railway / Fly.io | Individual Dockerfiles included |

---

### Deploying the Frontend to Vercel

1. Push your repository to GitHub.
2. Go to [vercel.com](https://vercel.com) → **New Project** → import your repository.
3. Set **Root Directory** to `frontend`.
4. Add the following environment variables in the Vercel dashboard:

```env
BETTER_AUTH_SECRET=<your-secret>
BETTER_AUTH_URL=https://your-app.vercel.app
NEXT_PUBLIC_BETTER_AUTH_URL=https://your-app.vercel.app
GITHUB_CLIENT_ID=<your-client-id>
GITHUB_CLIENT_SECRET=<your-client-secret>
GITHUB_TOKEN=<your-pat>

# Point to your hosted backend services (optional)
AI_CTO_URL=https://your-ai-cto-service.onrender.com
COST_ADVISOR_URL=https://your-cost-advisor.onrender.com

# Optional: Neo4j AuraDB
NEO4J_URI=bolt+s://xxxxxxxx.databases.neo4j.io
NEO4J_USER=neo4j
NEO4J_PASSWORD=<your-password>
```

> **Note**: If `AI_CTO_URL` or `COST_ADVISOR_URL` are unreachable, the frontend automatically activates **serverless-safe heuristic fallbacks** — no backend is required for the site to function.

5. Click **Deploy**.
6. Update your GitHub OAuth App's **Authorization callback URL** to `https://your-app.vercel.app/api/auth/callback/github`.

---

### Deploying Python Services to Render

1. Create a new **Web Service** on [render.com](https://render.com).
2. Connect your GitHub repository.
3. Set **Root Directory** to `ai_cto` or `cost_advisor_module`.
4. Set **Build Command**: `pip install -r requirements.txt`
5. Set **Start Command**:
   - AI CTO: `uvicorn ai_cto.server:app --host 0.0.0.0 --port $PORT`
   - Cost Advisor: `uvicorn cost_advisor_module.main:app --host 0.0.0.0 --port $PORT`
6. Add required environment variables.
7. Deploy.

---

### Docker Support

Several services include `Dockerfile`s for containerized deployment:

```bash
# Build and run agent-service
cd agent-service
docker build -t agent-service .
docker run -p 4000:4000 --env-file ../.env agent-service

# Build and run pipeline-service
cd pipeline-service
docker build -t pipeline-service .
docker run -p 3002:3002 --env-file ../.env pipeline-service

# Build and run github-integration
cd github-integration
docker build -t github-integration .
docker run -p 4004:4004 --env-file ../.env github-integration
```

---

## 🔧 Troubleshooting

### `Cannot find module 'dotenv'` in a sub-service
```bash
# Run setup from the root to install all dependencies
npm run setup

# Or install manually in the failing service
cd <service-directory>
npm install
```

### GitHub OAuth 401 / 404 errors
- Verify that `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` match your GitHub OAuth App.
- Ensure the callback URL in GitHub settings exactly matches `BETTER_AUTH_URL/api/auth/callback/github`.
- Re-authenticate by clearing your browser session and logging in again.

### AI service unreachable (analysis falls back to heuristics)
- Confirm the Python virtual environment is active: `source .venv/bin/activate` (Linux/Mac) or `.venv\Scripts\activate` (Windows).
- Check that `AI_CTO_URL=http://127.0.0.1:8081` in your `.env`.
- Verify the service started: `curl http://localhost:8081/health`.

### Sentry webhooks not triggering Slack messages
- Confirm `SENTRY_WEBHOOK_SECRET` matches the secret in your Sentry Internal Integration.
- Check `ALLOWED_LEVELS` includes the severity level of your test error (e.g., `error,fatal,critical`).
- Verify `SLACK_WEBHOOK_URL` is a valid Slack Incoming Webhook URL.
- Inspect pipeline-service logs for signature validation failures.

### Neo4j connection errors
- These are non-fatal — the system operates in fallback mode without Neo4j.
- If you want graph persistence, ensure Neo4j is running and `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` are set correctly.

### Port conflicts
Set `ORCHESTRATOR_AUTO_KILL_PORTS=1` in your `.env` to automatically kill processes on conflicting ports before startup.

---

## 🔮 Future Improvements

- [ ] **Real-time WebSocket alerts** — Push Sentry errors and CI failures to the dashboard as they happen.
- [ ] **Multi-provider LLM routing** — Intelligent fallback chain: NVIDIA NIM → Gemini → Anthropic → Rule-based.
- [ ] **GitHub Actions integration** — Trigger analysis runs automatically on push events.
- [ ] **DORA metrics tracking** — Measure deployment frequency, lead time, MTTR, and change failure rate over time.
- [ ] **Team collaboration** — Multi-user support with role-based access control.
- [ ] **Slack slash commands** — Query the AI CTO directly from Slack (`/analyze owner/repo`).
- [ ] **Cost budget alerting** — Trigger alerts when projected cloud spend exceeds set thresholds.
- [ ] **Historical trend analysis** — Track CI health, issue count, and cost metrics over time with charting.
- [ ] **Plugin system** — Allow custom analyzers and alert channels to be plugged in.

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. **Fork** the repository and clone your fork locally.
2. Create a **feature branch**: `git checkout -b feature/your-feature-name`
3. Make your changes, following the existing code style.
4. **Write tests** for new functionality where applicable.
5. Run existing tests:
   ```bash
   # Node.js tests (pipeline-service)
   cd pipeline-service && npm test

   # Python tests (cost advisor)
   cd cost_advisor_module && python -m pytest
   ```
6. Commit your changes: `git commit -m "feat: describe your change"`
7. Push to your branch: `git push origin feature/your-feature-name`
8. Open a **Pull Request** against `main` with a clear description of your changes.

### Code Style
- **TypeScript/JavaScript**: Follow the existing ESLint/Prettier configuration.
- **Python**: Follow PEP 8; use type hints on all function signatures.
- **Commits**: Use [Conventional Commits](https://www.conventionalcommits.org/) format.

---

## 📄 License

This project is licensed under the **MIT License**.

```
MIT License

Copyright (c) 2026 AI CTO Agent Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

<div align="center">
  <strong>Built with ☕ and AI</strong><br/>
  <em>If this project helped you, consider giving it a ⭐ on GitHub</em>
</div>
