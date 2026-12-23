# Contributing

## Ground rules

1. **No fake functionality.** Don't hardcode metrics, fabricate execution results or ship buttons that do nothing.
   If a module isn't built, the UI says so.
2. **Security first.** Every workspace-scoped route uses `WorkspaceGuard` together with `@RequirePermission(...)`, and every
   query filters by `workspaceId`. New permissions go in `backend/src/workspaces/roles.ts`, and the UI mirror
   goes in `frontend/src/lib/permissions.ts`.
3. **Strict TypeScript.** Don't use `any` unless there is no alternative, and explain why when you do. Lint and type checks must pass.
4. **Business logic lives in services**, not controllers. Anything expensive goes through a queue (Phase 3+).
5. **Never commit secrets.** `.env` files are ignored. Use `.env.example` to document new variables.

## Workflow

```bash
git checkout -b feat/<short-name>
# backend
cd backend && npm run lint && npm run typecheck && npm test && npm run test:e2e
# frontend
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

- Add tests with every change: unit tests next to the code (`*.spec.ts` / `*.test.ts(x)`), and e2e tests in `backend/test/`.
  New workspace routes need an isolation test (a non-member gets 404) and an RBAC test.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`).
- Record significant architectural decisions in the ADR table in `docs/ARCHITECTURE.md`.
- PRs must pass CI: typecheck, lint, tests, build and `npm audit` (high severity or above).

## Code style

- Backend: NestJS modules by domain, DTOs with `class-validator`, Mongoose schemas with explicit indexes
  (`workspaceId` first in compound indexes), `applyJsonHygiene` on every schema.
- Frontend: server components for static shells and client components for interactive views; TanStack Query for
  server state, Zustand only for client state; keep loading, empty and error states on every data view.
