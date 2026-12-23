# Security model

Security is a product requirement. This file lists what is **implemented and tested** (✅) and what is
**planned** (with its phase). Report vulnerabilities privately to the maintainers. Do not open a public issue.

## Threats considered

| Threat | Mitigation | Status / test |
|---|---|---|
| Credential stuffing / brute force | Per-IP rate limit (Redis), per-account lockout, argon2id | ✅ `auth.e2e` lockout + 429 tests |
| User enumeration | Same error and similar timing for unknown user, bad password and locked account (dummy-hash verify) | ✅ e2e |
| XSS stealing a session | Access token in memory only; refresh token httpOnly; CSP; React escaping | ✅ (CSP allows inline scripts, see limitations) |
| Stolen refresh token | Rotation on every use; reuse after a 15 s grace window revokes the whole family; absolute lifetime is never extended | ✅ e2e |
| CSRF on cookie endpoints | `SameSite=Strict` + path-scoped cookie + required custom header + `Origin` allowlist | ✅ e2e |
| Revocation lag | Every request checks token version and session family, so logout, revoke and password change apply immediately | ✅ e2e |
| Cross-tenant access (IDOR) | `WorkspaceGuard` resolves membership per request; every query filters by `workspaceId`; non-members get 404 | ✅ `workspaces.e2e` |
| Privilege escalation | Central permission matrix; admins can't touch owners; last-owner invariant; guard fails closed when a route has no permission declared | ✅ unit + e2e |
| NoSQL injection | DTO type validation + `forbidNonWhitelisted` + Mongoose `sanitizeFilter` globally; server-built operators go through `trusted()` | ✅ e2e |
| Mass assignment | Whitelisted DTOs; unknown fields → 400 | ✅ e2e |
| Secret leakage via logs | pino redaction paths + value-pattern redaction (`sk-…`, `AIza…`, JWTs, Bearer) | ✅ unit |
| Secret leakage via API | `select:false` on secret fields; JSON transform strips hidden fields; refresh token never in a response body | ✅ e2e |
| Credentials at rest | AES-256-GCM, random 96-bit IV, workspace-bound AAD, key IDs for rotation | ✅ unit; consumed in Phase 2 |
| Misconfiguration | zod-validated env; production refuses insecure cookies, wildcard CORS, placeholder secrets, in-memory rate limits | ✅ unit |
| Open redirect after login | `next` parameter limited to same-origin relative paths | ✅ frontend unit |
| Password in URL on failed hydration | All credential forms are `method="post"` | ✅ (found during browser testing) |
| Clickjacking / sniffing | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, HSTS in production | ✅ |
| Information disclosure in errors | Global filter: generic 500 message, no stack traces, request ID for correlation | ✅ |

## Planned controls

| Control | Phase |
|---|---|
| Provider credential storage and redaction in traces | 2 |
| Token budgets, max iterations, execution timeouts | 2–3 |
| SSRF guard for MCP HTTP transports (resolve DNS, block private, link-local and metadata ranges, re-check on redirect) | 4 |
| Tool allowlists, per-tool enable/disable, human approval for sensitive tools; tool output treated as untrusted | 4 |
| Sandboxed stdio MCP servers (no execution of arbitrary code on the API host) | 4 |
| Prompt-injection test datasets | 4–5 |
| API keys: prefixed, hashed, scoped, expiring | 5 |
| Webhook HMAC signatures, delivery-URL SSRF guard | 5 |
| Nonce-based CSP, MFA, email verification, password reset, dependency and container scanning | 6 |

## Operational guidance

- Generate secrets with `openssl rand`. Never reuse development secrets in production.
- Rotate encryption keys by putting a new key first in `ENCRYPTION_KEYS` and keeping the old one after it.
  Re-encryption of stored values (`needsRotation`) will be wired up with the credentials module in Phase 2.
- Set `TRUST_PROXY` to the exact number of reverse-proxy hops so that rate limits and audit IPs are correct.
- Session data expires through a TTL index. Audit logs expire after `AUDIT_LOG_RETENTION_DAYS`.
