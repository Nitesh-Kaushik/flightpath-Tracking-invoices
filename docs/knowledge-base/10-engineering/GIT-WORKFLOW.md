# Git Workflow & Branching Strategy

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready; deploys to VPS |
| `feature/*` | New features |
| `fix/*` | Bug fixes |


## Workflow

1. Branch from `main`
2. Implement + update knowledge base
3. `npm run build`
4. PR to `main` (or direct merge for solo team)
5. Deploy via `scripts/deploy-to-vps.ps1`

## Commits

- Imperative mood: "Add inventory module API"
- One logical change per commit when possible
- Never commit: `.env`, `*.tgz`, secrets
- After clone, run `npm run hooks:install` (or `setup-dev` / `PULL-AND-RUN.bat`) so:
  - `.githooks/prepare-commit-msg` strips Cursor / AI co-author trailers
  - `.githooks/commit-msg` **blocks** the commit if Cursor attribution remains

Turn off **Cursor Settings → Agents → Attribution → Commit attribution** so the agent does not inject co-author lines. The repo hooks are the backup. **Team policy: no Cursor traces in git history.**

## Pull requests

Include:
- Summary of change
- KB checklist from MAINTENANCE.md
- Test plan (smoke steps)

## VPS sync

- GitHub `main` is source of truth for code
- VPS receives code via tar deploy, not git pull
