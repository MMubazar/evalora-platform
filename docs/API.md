# API reference (Phase 1)

Base URL: `/api/v1`. All bodies are JSON. Swagger UI: `/api/docs`. OpenAPI JSON: `/api/docs/openapi.json`.

## Conventions

- **Auth:** `Authorization: Bearer <accessToken>` on every route except those marked *public*.
- **Cookie endpoints** (`/auth/refresh`, `/auth/logout`) need the `ar_rt` httpOnly cookie **and** the header
  `X-Requested-With: agentreliability`. If the browser sends an `Origin`, it must be in `CORS_ORIGINS`.
- **Errors** share one shape:
  ```json
  { "statusCode": 400, "error": "Bad Request", "message": "…" | ["…"], "code": "OPTIONAL_CODE", "requestId": "uuid" }
  ```
  `requestId` matches the `X-Request-Id` response header and the server log line.
- **Validation:** unknown body fields are rejected (`400`). Mongo operators inside input are rejected.
- **Pagination:** cursor based. Pass `?limit=1..100&cursor=<nextCursor>` and receive `{ items, nextCursor }`.
- **Rate limits:** 300 requests/min per IP globally; `AUTH_RATE_LIMIT_PER_MINUTE` (default 10) on
  login, register and password change; 30/min on refresh. Over the limit returns `429`.

## Auth

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/auth/register` | public | `{ email, name, password (12–128), workspaceName? }` | `201 { user, accessToken, expiresIn }` + sets `ar_rt` |
| POST | `/auth/login` | public | `{ email, password }` | `200 { user, accessToken, expiresIn }` + sets `ar_rt` |
| POST | `/auth/refresh` | cookie + CSRF header | — | `200 { user, accessToken, expiresIn }` + rotates `ar_rt` |
| POST | `/auth/logout` | cookie + CSRF header | — | `204`, revokes the session family, clears the cookie |

Refresh outcomes:

| Status | `code` | Meaning |
|---|---|---|
| 200 | — | Rotated |
| 409 | `REFRESH_RACE` | Token was rotated moments ago by another tab. Retry once; the browser already holds the new cookie |
| 401 | `REFRESH_REUSE` | A rotated token was replayed. The whole session family is now revoked |
| 401 | — | Missing, expired or revoked session |

Login failures always return the same `401 Invalid email or password`, whether the account doesn't exist,
the password is wrong or the account is locked.

## Account (`/users/me`)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/users/me` | — | Current user |
| PATCH | `/users/me` | `{ name }` | |
| POST | `/users/me/password` | `{ currentPassword, newPassword }` | Revokes every session, then returns a fresh `{ accessToken }` and sets a new cookie |
| GET | `/users/me/sessions` | — | `[{ id, ip, userAgent, createdAt, lastActiveAt, expiresAt, current }]` |
| DELETE | `/users/me/sessions/:sessionId` | — | `204`. Revokes that device immediately |
| POST | `/users/me/sessions/revoke-others` | — | `204` |

## Workspaces

Non-members get `404` on every `/workspaces/:workspaceId/**` route.

| Method | Path | Permission | Body |
|---|---|---|---|
| GET | `/workspaces` | (authenticated) | — → `[{ id, name, slug, role, createdAt }]` |
| POST | `/workspaces` | (authenticated) | `{ name }` → caller becomes owner |
| GET | `/workspaces/:workspaceId` | `workspace:read` | — → summary + `counts.members` |
| PATCH | `/workspaces/:workspaceId` | `workspace:update` | `{ name }` |
| DELETE | `/workspaces/:workspaceId` | `workspace:delete` | `{ confirmName }` must equal the workspace name (soft delete) |
| GET | `/workspaces/:workspaceId/members` | `members:read` | — |
| POST | `/workspaces/:workspaceId/members` | `members:manage` | `{ email, role }`; the user must already be registered |
| PATCH | `/workspaces/:workspaceId/members/:memberId` | `members:manage` | `{ role }` |
| DELETE | `/workspaces/:workspaceId/members/:memberId` | `workspace:read` | Managers remove others; anyone can remove themselves (leave) |
| GET | `/workspaces/:workspaceId/audit-logs` | `audit:read` | `?limit&cursor` |

### Permission matrix

| Permission | owner | admin | developer | viewer |
|---|:-:|:-:|:-:|:-:|
| workspace:read, members:read | ✓ | ✓ | ✓ | ✓ |
| workspace:update, members:manage, audit:read | ✓ | ✓ | | |
| workspace:delete | ✓ | | | |

Extra rules: admins cannot grant, change or remove the owner role. A workspace always keeps at least one owner.

## Health

| GET | `/health/live` | public | `{ status: "ok" }` |
|---|---|---|---|
| GET | `/health/ready` | public | `{ status, checks: { mongo, redis } }`, or `503` when a dependency is down |
