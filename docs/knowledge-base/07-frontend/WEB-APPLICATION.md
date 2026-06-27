# Web Application (`@flipkart/web`)

## Stack
Next.js 15 App Router, React 19, Tailwind CSS, Socket.io client

## Route map

| Path | File | Permission |
|------|------|------------|
| / | app/page.tsx | dashboard |
| /login | app/login/page.tsx | public |
| /settings/account | app/settings/account/page.tsx | authenticated |
| /workspace/* | workspace pages | per module |
| /management/* | management pages | per module |

## Key components

| Component | Path | Role |
|-----------|------|------|
| AppShell | components/layout/app-shell.tsx | Auth gate, header |
| Sidebar | components/layout/sidebar.tsx | Permission-filtered nav |
| CrudTable | components/crud/crud-table.tsx | Data tables |
| ImportExportButtons | components/crud/import-export.tsx | CSV/XLSX |

## API client (`lib/api.ts`)

| Function | Purpose |
|----------|---------|
| apiFetch(path, options) | Authenticated JSON fetch |
| restoreSession() | Validate stored token on login page |
| downloadExport(path, filename) | Blob download for exports |
| getApiBase() | Same-origin /api in browser |

## Auth context

- Stores user, permissions, tokens in localStorage
- `can(permission)` — UI gating
- `updateCredentials` — PATCH /api/auth/credentials

## Next.js config

Rewrites `/api/:path*` → `${API_URL}/api/:path*` — **critical for production CORS**

## Build

```bash
npm run build -w @flipkart/web
```

Docker: `API_URL` build arg must be `http://flipkart-api:4000` in compose network.

## Testing

- Component tests for CrudTable (future)
- E2E: Playwright against /login + one CRUD module
