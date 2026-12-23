<div align="center">

# 🤖 AgentReliability

### 🧪 AI Agent Testing, Evaluation & Observability Platform

**Build smarter AI agents. Measure their reliability. Ship with confidence.** 🚀

![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.1-61DAFB?logo=react&logoColor=black)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs)
![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Phase](https://img.shields.io/badge/Phase-1%20of%206-7C5CFF)

<img src="docs/screenshots/landing.png" alt="AgentReliability landing page" width="900" />

</div>

---

AgentReliability is a developer platform for testing, evaluating, benchmarking and monitoring AI agents and
LLM-powered applications. It measures agent performance, validates tool calls, compares LLM providers, shows
execution traces, detects failures and runs automated regression evaluations, so you get numbers instead of
impressions. 📊

> 🚧 **Project status: Phase 1 of 6 complete.**
> The foundation is built and tested: authentication, workspaces, RBAC, audit logging, the security baseline,
> the design system and the app shell. Agent, provider, evaluation, MCP and observability modules are
> **not built yet**. They appear in the sidebar as disabled items marked with the phase that delivers them.
> See the [🗺️ Roadmap](#️-development-roadmap).

---

## 📚 Contents

- [📸 Screenshots](#-screenshots)
- [✅ What works today](#-what-works-today)
- [🔮 Planned features](#-planned-features)
- [🏗️ Architecture](#️-architecture)
- [🧰 Technology stack](#-technology-stack)
- [📁 Project structure](#-project-structure)
- [⚡ Getting started](#-getting-started)
- [🔐 Environment variables](#-environment-variables)
- [🐳 Docker](#-docker)
- [🧪 Testing](#-testing)
- [🔌 API](#-api)
- [🛡️ Security](#️-security)
- [⚠️ Limitations](#️-limitations)
- [🗺️ Development roadmap](#️-development-roadmap)

---

## 📸 Screenshots

### 📊 Dashboard
Workspace overview, evaluation metric cards (empty until Phase 3), onboarding checklist and recent activity.

![Dashboard](docs/screenshots/dashboard.png)

### 🔑 Sign in & create account

| Sign in | Create account |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Register](docs/screenshots/register.png) |

### ⚙️ Settings

| 👥 Workspace settings: members, roles, audit log | 👤 Account settings: profile, password, sessions |
|---|---|
| ![Workspace settings](docs/screenshots/workspace-settings.png) | ![Account settings](docs/screenshots/account-settings.png) |

---

## ✅ What works today

| Area | Capability |
|---|---|
| 👤 **Accounts** | Register, sign in, sign out, profile edit, password change (signs out all other devices) |
| 🎟️ **Sessions** | 15-minute access JWT held in memory only; rotating httpOnly refresh cookie; refresh-token reuse detection; list and revoke devices |
| 🏢 **Workspaces** | Create, rename, switch, soft-delete (owner, with name confirmation); a default workspace is created on registration |
| 👥 **Team & RBAC** | Owner / Admin / Developer / Viewer; add members by email, change roles, remove, leave; last-owner protection |
| 🧱 **Isolation** | Every workspace route resolves membership server-side; non-members get `404`, cross-workspace member IDs are rejected |
| 📜 **Audit log** | Security-relevant actions recorded with actor and IP, cursor-paginated, TTL retention |
| 🔒 **Security baseline** | argon2id, account lockout, Redis-backed rate limiting, CSRF defence, Helmet, strict CORS, input validation, Mongo operator-injection defence, log redaction, AES-256-GCM secret encryption service (used from Phase 2) |
| 🎨 **UI** | Dark-first design system with a light theme, responsive app shell, workspace switcher, dashboard, workspace settings, account settings, and loading / empty / error states |
| 🛠️ **Ops** | Health/readiness probes, Swagger/OpenAPI, Dockerfiles, docker compose, GitHub Actions CI |

ℹ️ The dashboard's evaluation metrics (agents, runs, reliability, latency, tokens, spend) show **“—”** until
Phase 3 starts storing real runs. Nothing on the dashboard is made up.

## 🔮 Planned features

| Module | Phase |
|---|---|
| 🧠 LLM providers (OpenAI, Anthropic, Gemini, mock), encrypted credentials, pricing, agents with immutable versions | 2️⃣ |
| 📦 Datasets (JSON/JSONL import/export, versioning), BullMQ evaluation engine, 15 metrics, Python grading worker (DeepEval, LLM-as-a-Judge), reports, live progress | 3️⃣ |
| 🔧 MCP integration (official TypeScript SDK), tool registry, tool-call evaluation, traces and span timeline (React Flow) | 4️⃣ |
| 🏆 Model benchmarking, failure analysis, suites/baselines/regression gates, API keys, CLI, GitHub Action | 5️⃣ |
| 📈 Analytics, hardening pass (nonce CSP, etc.), Playwright E2E, deployment guide | 6️⃣ |

## 🏗️ Architecture

```text
Browser ──▶ frontend (Next.js :3000) ──/api/v1/* rewrite──▶ backend (NestJS :4000)
                                                               │  guards: Throttler → AccessToken → Workspace+Permission
                                                               ├── MongoDB (Mongoose)
                                                               ├── Redis (rate limits; queues from P3)
                                                               └── (P3) BullMQ ─▶ Node agent worker / Python grading worker
```

🔁 The frontend proxies `/api/v1/*` to the backend, so the refresh cookie stays first-party (`SameSite=Strict`)
and the backend URL never ships in the client bundle. Full design notes, decision records, the schema plan
and the UI direction are in 📄 **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## 🧰 Technology stack

| Layer | Choice (version) |
|---|---|
| 🖥️ Frontend | Next.js 16.4 (App Router), React 19.1, TypeScript strict, Tailwind CSS 4, shadcn-style components on Radix, Framer Motion, TanStack Query 5, Zustand 5, react-hook-form + zod 4, Lucide, Geist |
| ⚙️ Backend | NestJS 11, Node 20.19+, Mongoose 8, MongoDB 8, Redis 7 (ioredis 5), @nestjs/throttler 6, @nestjs/jwt, argon2, Helmet, nestjs-pino, Swagger |
| 🧪 Testing | Jest + Supertest + mongodb-memory-server (backend), Vitest + Testing Library (frontend) |
| 🐳 Infra | Docker, Docker Compose, GitHub Actions |
| 🔜 Later phases | BullMQ, WebSockets, OpenAI / Anthropic / Gemini SDKs, MCP TypeScript SDK, Python + DeepEval + pytest, Recharts, React Flow |

The reasons behind version choices (e.g. NestJS 11 rather than 12, nestjs-pino 4 on Node 20) are recorded in
the decision table in `docs/ARCHITECTURE.md`.

## 📁 Project structure

```text
.
├── backend/                 NestJS API
│   ├── src/
│   │   ├── auth/            register/login/refresh/logout, sessions, password, guards
│   │   ├── users/           user model + service
│   │   ├── workspaces/      workspaces, members, roles.ts (permission matrix), WorkspaceGuard
│   │   ├── audit-logs/      append-only audit trail with TTL retention
│   │   ├── common/          crypto (AES-GCM, tokens), decorators, filters, DTOs, redaction
│   │   ├── config/          zod-validated environment
│   │   ├── database/        Mongoose setup + plugins (soft delete, JSON hygiene)
│   │   ├── redis/  health/
│   │   ├── app.module.ts  setup-app.ts  main.ts
│   └── test/                e2e suites (in-memory MongoDB)
├── frontend/                Next.js app
│   └── src/
│       ├── app/             (auth)/login, (auth)/register, (app)/dashboard, (app)/workspace/settings, (app)/settings, landing
│       ├── components/      ui/ primitives, layout/ shell, landing/, brand/
│       ├── hooks/           use-current-workspace
│       └── lib/             api client, stores, queries, validation, permissions mirror
├── docs/                    ARCHITECTURE.md, API.md, SECURITY.md, screenshots/
├── .github/workflows/ci.yml
├── docker-compose.yml
├── .env.example
├── CONTRIBUTING.md
└── README.md
```

## ⚡ Getting started

### 📋 Prerequisites

- 🟢 Node.js **20.19+** and npm 10
- 🍃 MongoDB 7+ and 🟥 Redis 6+ (installed locally, or started with Docker, see below)

### 1️⃣ Configure the environment

```bash
cp .env.example backend/.env
# Generate secrets and paste them into backend/.env:
openssl rand -base64 48                 # JWT_ACCESS_SECRET
echo "k1:$(openssl rand -base64 32)"    # ENCRYPTION_KEYS
```

The backend will not start without a valid configuration. It reports every invalid variable by name and never
prints the values.

### 2️⃣ Start MongoDB and Redis

Use local services, or:

```bash
cp .env.example .env   # fill MONGO_ROOT_PASSWORD, REDIS_PASSWORD, JWT_ACCESS_SECRET, ENCRYPTION_KEYS
docker compose up -d mongodb redis
# then point backend/.env at them, e.g.
# MONGODB_URI=mongodb://agentreliability:<pw>@127.0.0.1:27017/agentreliability?authSource=admin
# REDIS_URL=redis://:<pw>@127.0.0.1:6379
```

### 3️⃣ Install and run

```bash
cd backend  && npm install && npm run dev     # http://localhost:4000  (Swagger: /api/docs)
cd frontend && npm install && npm run dev     # http://localhost:3000
```

🎉 Open http://localhost:3000, create an account, and you will land on the dashboard of your new workspace.

| URL | Purpose |
|---|---|
| 🌐 http://localhost:3000 | Web app |
| 🔌 http://localhost:4000/api/v1 | REST API |
| 📘 http://localhost:4000/api/docs | Swagger UI (disabled by default in production) |
| 💓 http://localhost:4000/api/v1/health/ready | Readiness (Mongo + Redis) |

## 🔐 Environment variables

All variables are documented in [`.env.example`](.env.example). The important ones:

| Variable | Required | Notes |
|---|---|---|
| `MONGODB_URI` | ✅ yes | |
| `REDIS_URL` | ✅ yes (prod) | Rate-limit storage; `RATE_LIMIT_MEMORY=true` is test-only and rejected in production |
| `JWT_ACCESS_SECRET` | ✅ yes | ≥ 32 chars; placeholder-looking values are rejected in production |
| `ENCRYPTION_KEYS` | ✅ yes | `keyId:base64(32 bytes)`, comma-separated; first key is active, the rest decrypt only (rotation) |
| `CORS_ORIGINS` | ✅ yes (prod) | Explicit allowlist; also used to validate `Origin` on cookie endpoints |
| `COOKIE_SECURE` | ✅ yes (prod) | Must be `true` in production |
| `TRUST_PROXY` | ↪️ behind a proxy | Number of trusted hops, so rate limits and audit logs see the real client IP |
| `BACKEND_URL` | 🖥️ frontend | Server-side rewrite target; never exposed to the browser |

## 🐳 Docker

```bash
cp .env.example .env    # fill every blank secret
docker compose up -d --build
```

- 🔒 All ports bind to `127.0.0.1` only.
- 🔑 MongoDB and Redis require passwords.
- 👤 Both app images run as the non-root `node` user, and the backend image has a health check.
- 🌍 For HTTPS deployments, set `COOKIE_SECURE=true`, `NODE_ENV=production` and an explicit `CORS_ORIGINS`.

> ⚠️ The Dockerfiles and compose file were written but not run on the build machine, which had no Docker
> engine. CI does not build images yet.

## 🧪 Testing

```bash
cd backend
npm test            # unit: encryption, RBAC matrix, redaction, password policy, env validation
npm run test:e2e    # e2e: auth, refresh rotation/reuse, lockout, rate limit, RBAC, isolation, audit
npm run lint && npm run typecheck

cd frontend
npm test            # api client refresh/retry, redirect safety, permissions, form validation, components
npm run lint && npm run typecheck && npm run build
```

The e2e suites start an in-memory MongoDB. They use a local `mongod` binary if one exists, or download one in
CI. Paid API credentials are never needed; mock LLM providers arrive in Phase 2 together with the provider layer.

✅ Current results: **backend 17 unit + 27 e2e passing, frontend 18 passing**, lint and strict type checks clean.

## 🔌 API

Base path `/api/v1`. Interactive docs are at `/api/docs`, and the raw OpenAPI JSON is at `/api/docs/openapi.json`.
There is an endpoint reference with request and response notes in 📄 **[docs/API.md](docs/API.md)**.

## 🛡️ Security

The full model is in 📄 **[docs/SECURITY.md](docs/SECURITY.md)**. Highlights:

- 🧠 Access tokens exist only in memory. Refresh tokens are opaque, stored as SHA-256 hashes, rotated on every
  use, revoked as a whole family if one is reused, and never extended beyond the original login lifetime.
- 🔄 Each request checks that the access token's user, token version and session family are still valid, so
  logout, session revocation and password changes take effect immediately.
- 🚫 Workspace authorization fails closed: a workspace route without a declared permission returns `403`.
- 🔐 Provider credentials (Phase 2) are encrypted with AES-256-GCM. The ciphertext is bound to its workspace
  through associated data and supports key rotation. Keys are never returned, logged or traced.
- 🙈 No real secrets live in this repository or its documentation.

## ⚠️ Limitations

- 📍 Phase 1 scope only: no agents, providers, datasets, evaluations, MCP, traces or analytics yet.
- ✉️ Members must already have an account before they can be added; email invitations need an email service
  (planned with webhooks in Phase 5).
- 🔑 No email verification, password reset by email or MFA yet. These are tracked for the Phase 6 hardening pass.
- 🧩 The frontend CSP allows `'unsafe-inline'` scripts (needed for Next.js hydration without nonces). A
  nonce-based CSP is planned for Phase 6.
- 🐳 Docker images have not been built or run on the build machine.

## 🗺️ Development roadmap

- [x] ✅ **Phase 1**: Architecture, design system, project setup, authentication, workspaces, RBAC, audit, CI
- [ ] 🧠 **Phase 2**: LLM provider abstraction, encrypted credentials, agents and versions, agent execution
- [ ] 📦 **Phase 3**: Datasets, evaluation engine (BullMQ), metrics and graders, Python worker, reports
- [ ] 🔧 **Phase 4**: MCP integration, tool-call evaluation, traces and observability
- [ ] 🏆 **Phase 5**: Benchmarking, failure analysis, regression testing, API keys, CLI and CI/CD
- [ ] 📈 **Phase 6**: Analytics, security hardening, Playwright E2E, Docker validation, deployment

## 🤝 Contributing

See 📄 **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## 📄 License

MIT (if adopted for the project).

---

<div align="center">

**🤖 AgentReliability: Engineering trust into AI agents.** 💜

</div>
