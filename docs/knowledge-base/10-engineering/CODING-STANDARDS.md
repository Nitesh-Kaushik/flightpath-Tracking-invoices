# Coding Standards

## TypeScript

- Strict mode enabled in all packages
- Prefer `async/await` over raw promises
- Validate HTTP bodies with Zod at route boundary
- Use `@flipkart/database` types — avoid duplicating enums

## API routes

```typescript
// Pattern
router.get('/', requirePermission('module'), async (req, res, next) => {
  try {
    const data = await prisma.model.findMany({ where: ownerScope(req.user!) });
    res.json(data);
  } catch (err) {
    next(err);
  }
});
```

- Always `next(err)` in catch — never swallow
- Use `paramId(req)` for route params
- Mutations: `assertOwnsRecord` for members

## React / Next.js

- `'use client'` only when hooks needed
- API calls via `apiFetch` — not raw fetch to external origin
- Permission checks: `useAuth().can('permissionKey')`

## Automation

- Close browser in `finally` blocks
- Human-like delays between actions
- Never hardcode credentials — read from Account/decrypt helpers

## Error messages

- User-facing: clear, no stack traces
- 404 for unauthorized access (not 403) on ownership failures

## PR requirements

- `npm run build` passes
- KB updated per [MAINTENANCE.md](../MAINTENANCE.md)
- No secrets in diff
