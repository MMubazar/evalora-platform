# AgentReliability — Architecture

Status: **Phase 1 implemented** (foundation, auth, workspaces, RBAC, security baseline, design system).
Later phases are planned below and marked as such. Nothing in this document describes a module as
built unless code and tests for it exist in the repository.

---

## 1. Repository analysis (at project start)

The working directory was empty — no existing code, configuration or git history to preserve.
Local environment at start: Node 20.19, Python 3.10, MongoDB 8.0 (local), Redis (local), no Docker
engine (Docker files are provided but could not be exercised on the build machine).

## 2. System overview

```text
                ┌──────────────────────────────┐
 Browser ──────▶│  frontend (Next.js, :3000)   │  App Router, React 19, TanStack Query, Zustand
                │  /api/* rewritten to backend │  Access token in memory only
                └──────────────┬───────────────┘
                               │ same-origin proxy (cookies stay first-party)
                ┌──────────────▼───────────────┐
                │  backend (NestJS, :4000)     │  REST /api/v1, Swagger /api/docs, WebSockets (P3)
                │  guards: JWT → Workspace →   │
                │          Permission          │
                └───┬───────────┬──────────┬───┘
                    │           │          │
              MongoDB      Redis          BullMQ queues (P3)
              (Mongoose)   (rate limit,   ├── agent-execution  → Node worker (provider SDKs, MCP SDK)
                            queues, pub)  └── metric-grading   → Python worker (DeepEval, judges)
```

### Responsibilities

| Component | Owns | Never does |
|---|---|---|
| `frontend/` | Rendering, client state, optimistic UI | Hold provider keys, compute metrics, trust its own role checks for security |
| `backend/` API | Authn/z, validation, persistence, orchestration, enqueueing | Long-running LLM calls inside a request |
| `backend/` workers (P3) | Agent execution, MCP tool calls, tracing | Accept HTTP traffic |
| `evaluation-worker/` (P3, Python) | Metric computation (DeepEval, semantic similarity, LLM judges) | Hold user sessions or reach MongoDB collections beyond results |

## 3. Key decisions (ADR summary)

| # | Decision | Rationale |
|---|---|---|
| 1 | NestJS **11** (not 12) | 12 was released recently; 11 has a mature ecosystem (`@nestjs/mongoose`, throttler, swagger) and is fully compatible. |
| 2 | Mongoose **8** | `@nestjs/mongoose@11` officially supports it; v9 offers nothing we need yet. |
| 3 | Next.js **16.4** App Router, Tailwind **4**, React 19.1 | Started on 15.5; moved to 16 because 15.x bundles a PostCSS version with open high-severity advisories (`npm audit` gate in CI). No middleware/async-params code existed yet, so the migration was trivial. |
| 3b | zod **4.6** (frontend + backend env validation) | zod < 4.6.6 has a memory-exhaustion advisory (GHSA-mrhx-c7xc-m3w5). |
| 3c | nestjs-pino **4.6** (not 5.x) | 5.x requires Node ≥ 22.12; the project targets Node 20.19 LTS. |
| 4 | Access JWT (15 min, memory only) + opaque refresh token (httpOnly cookie, hashed in DB) | Access token never touches browser storage (XSS can't exfiltrate a persistent credential). Refresh tokens are revocable and rotated. |
| 5 | Refresh rotation with **reuse detection** | Each refresh issues a new token in the same *family*. Presenting an already-rotated token revokes the entire family (stolen-token signal). |
| 6 | Workspace in the URL path: `/api/v1/workspaces/:workspaceId/...` | Explicit, cacheable, auditable. `WorkspaceGuard` resolves membership on every request; services receive a `workspaceId` and every query filters by it. |
| 7 | Permission matrix instead of ad-hoc role checks | `@RequirePermission('members:manage')` maps to roles in one table (`permissions.ts`) — easy to audit and test. |
| 8 | argon2id password hashing | OWASP-recommended; memory-hard. |
| 9 | AES-256-GCM envelope with key IDs for secrets | Credentials (P2) are encrypted with a versioned key so keys can rotate without downtime. |
| 10 | Mongoose `sanitizeFilter` + `strictQuery` globally | Defence in depth against operator injection (`{"$gt": ""}`) on top of DTO validation. |
| 11 | Rate limiting backed by Redis | Works across multiple API instances; falls back to memory only in tests. |
| 12 | Python worker for grading | DeepEval and embedding tooling are Python-native; isolating it keeps the API process free of heavy ML deps. |
| 13 | Same-origin proxy from Next to API | Refresh cookie is first-party with `SameSite=Strict`; CORS stays locked to an allowlist for direct API clients. |

## 4. Folder structure

```text
AgentReliability/
├── backend/                      NestJS API (+ queue workers from Phase 3)
│   ├── src/
│   │   ├── main.ts               bootstrap: helmet, CORS, cookies, validation, swagger
│   │   ├── app.module.ts
│   │   ├── config/               zod-validated environment
│   │   ├── common/               crypto, guards, decorators, filters, pagination, redaction
│   │   ├── database/             mongoose plugins (soft delete, toJSON hygiene)
│   │   ├── auth/                 register/login/refresh/logout, sessions
│   │   ├── users/                profile, password change
│   │   ├── workspaces/           workspaces, members, RBAC
│   │   ├── audit-logs/           append-only audit trail (TTL retention)
│   │   ├── health/               liveness/readiness (Mongo + Redis)
│   │   └── (P2+) agents, providers, datasets, evaluations, mcp, tracing, …
│   └── test/                     e2e tests (in-memory MongoDB)
├── frontend/                     Next.js app
│   ├── src/app/                  routes (public, (auth), (app))
│   ├── src/components/           ui primitives, layout shell, feature components
│   ├── src/lib/                  api client, auth store, utils
│   └── src/hooks/
├── evaluation-worker/            (Phase 3) Python grading worker
├── docs/                         architecture, API, security
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## 5. Database schema plan

All workspace-owned collections carry `workspaceId` as the **first** field of every compound index
so queries are both isolated and efficient. Soft delete uses `deletedAt` (queries exclude it by default
via plugin). High-volume collections use TTL indexes for retention.

| Collection | Phase | Key fields | Indexes / notes |
|---|---|---|---|
| `users` | 1 ✅ | email (lowercased), passwordHash, name, failedLoginCount, lockedUntil, lastLoginAt, deletedAt | unique `email` |
| `workspaces` | 1 ✅ | name, slug, ownerId, deletedAt | unique `slug` |
| `workspacemembers` | 1 ✅ | workspaceId, userId, role, invitedBy | unique `{workspaceId,userId}`, `{userId}` |
| `sessions` (refresh tokens) | 1 ✅ | userId, familyId, tokenHash, expiresAt, revokedAt, replacedByHash, ip, userAgent | unique `tokenHash`, `{userId,revokedAt}`, TTL on `expiresAt` |
| `auditlogs` | 1 ✅ | workspaceId?, actorId, action, targetType, targetId, metadata, ip | `{workspaceId,createdAt:-1}`, TTL (configurable, default 365d) |
| `agents` | 2 | workspaceId, name, description, currentVersionId, status, deletedAt | `{workspaceId,deletedAt,updatedAt}` |
| `agentversions` | 2 | workspaceId, agentId, version, systemPrompt, providerId, model, params, toolIds, limits | unique `{agentId,version}` — immutable |
| `llmproviders` | 2 | workspaceId, kind (openai/anthropic/gemini/mock), label, credentialId, defaultModel, pricing[] | `{workspaceId,kind}` |
| `encryptedcredentials` | 2 | workspaceId, ciphertext, iv, authTag, keyId, last4 | never returned by API |
| `evaluationdatasets` | 3 | workspaceId, name, currentVersion, testCaseCount | |
| `datasetversions` | 3 | datasetId, version, testCaseIds snapshot hash | immutable |
| `evaluationtestcases` | 3 | workspaceId, datasetId, datasetVersion, input, expectedOutput, expectedToolCalls[], criteria, tags | `{datasetId,datasetVersion}` — separate docs, not embedded (100k+ scale) |
| `evaluationsuites` | 5 | workspaceId, agentId, datasetId, metrics, thresholds, baselineRunId | |
| `evaluationruns` | 3 | workspaceId, agentVersionId, datasetVersionId, status, progress, aggregates, config snapshot | `{workspaceId,createdAt:-1}`, `{status}` |
| `evaluationresults` | 3 | runId, testCaseId, output, status, latencyMs, tokens, cost, traceId, failureCategory | `{runId,status}` |
| `metricresults` | 3 | resultId, runId, metric, score, threshold, passed, graderType, graderModel, promptVersion, explanation, evidence | `{runId,metric}` |
| `agenttraces` | 4 | workspaceId, runId, agentId, status, totals | TTL (default 30d) |
| `tracespans` | 4 | traceId, parentSpanId, kind (llm/tool/retry), start, end, attributes (redacted) | `{traceId,start}`, TTL |
| `tooldefinitions` | 4 | workspaceId, source (mcp/builtin), serverId, name, inputSchema, enabled, requiresApproval | |
| `mcpservers` | 4 | workspaceId, transport (stdio-sandboxed/streamable-http), url, headers (encrypted), status | |
| `toolexecutions` | 4 | workspaceId, traceId, spanId, toolId, args, result (truncated), status, durationMs, error | TTL |
| `apikeys` | 5 | workspaceId, prefix, hash, scopes, lastUsedAt, expiresAt, revokedAt | unique `prefix` |
| `webhooks` | 5 | workspaceId, url, events, secret (encrypted), failures | |

## 6. Security model (Phase 1 implemented items marked ✅)

- ✅ argon2id hashing, password policy (length ≥ 12, not equal to email), account lockout after repeated failures
- ✅ Short-lived access JWT (issuer/audience/alg pinned), rotated refresh tokens, reuse detection, session revocation
- ✅ Refresh cookie: `httpOnly`, `Secure` (prod), `SameSite=Strict`, path-scoped to `/api/v1/auth`; refresh also requires an `X-Requested-With` header and an allowed `Origin` (CSRF defence)
- ✅ Workspace isolation guard + permission matrix; e2e tests prove cross-workspace access returns 404
- ✅ Owner invariants: an owner cannot be demoted/removed if they are the last owner; only owners grant ownership
- ✅ Helmet security headers, strict CORS allowlist, Redis-backed rate limiting (stricter on auth routes)
- ✅ Global ValidationPipe (`whitelist`, `forbidNonWhitelisted`), Mongo filter sanitisation
- ✅ Structured logging (pino) with redaction of auth headers, cookies, passwords, tokens, API keys
- ✅ Errors never leak stack traces in production; generic auth errors (no user enumeration)
- ✅ Audit log for security-relevant actions
- ✅ AES-256-GCM secret encryption service with key rotation support (consumed by providers in Phase 2)
- P4: SSRF guard for MCP HTTP transports (DNS resolution + private-range blocking), tool allowlists, approval gates
- P5: API keys (hashed, prefixed, scoped), webhook HMAC signing

## 7. Implementation roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Architecture, design system, project setup, auth, workspaces, RBAC, audit, security baseline, CI | ✅ done |
| 2 | Providers (OpenAI/Anthropic/Gemini/Mock) behind one interface, encrypted credentials, pricing table, agents + immutable versions, single-shot agent execution | next |
| 3 | Datasets (JSON/JSONL import/export, versions), BullMQ evaluation engine, deterministic graders, Python worker with DeepEval + LLM judge, reports, live progress via WebSocket | |
| 4 | MCP client (official SDK, Streamable HTTP + sandboxed stdio), tool registry, tool-call evaluation, traces/spans, trace timeline UI | |
| 5 | Benchmarks, failure analysis, suites/baselines/regression, API keys, CLI, GitHub Action | |
| 6 | Analytics, hardening pass, E2E (Playwright), Docker validation, deployment docs | |

## 8. UI design direction

- **Dark-first**, deep navy/charcoal base (`#0A0D14` → `#111624`), hairline borders (`white/6–10%`).
- Accents: electric violet (`#7C5CFF`) for primary actions, indigo for focus/selection, cyan (`#22D3EE`) for live/streaming states.
  Semantic colours for pass/fail/warn are separate from brand accents so status is never ambiguous.
- Typography: Geist Sans for UI, Geist Mono for IDs, tokens, latency numbers and JSON.
- Density over decoration: compact tables, 8px grid, cards only where grouping adds meaning.
- One ambient gradient glow per page at most; glass surfaces reserved for overlays (command menu, dialogs).
- Motion: 150–250 ms ease-out, used to communicate state (progress, streaming, expand) — never decorative loops.
- Visualisations planned for later phases: React Flow agent→tool graphs, span timelines, metric breakdown bars,
  model comparison radar/bar charts. No chart is rendered without backing data; empty states explain what produces data.
