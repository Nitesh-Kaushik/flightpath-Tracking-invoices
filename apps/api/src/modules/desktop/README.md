# Desktop API module — used by FlipkartSuite.exe

| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/desktop/bootstrap` | JWT | User + permissions + module list |
| `GET /api/desktop/sync` | JWT | Scoped counts + recent accounts |

Data always comes from Postgres via the API. Members are filtered with `ownerScope`; admins see all.
