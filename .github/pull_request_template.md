## Summary

- What changed and why:

## Verification & Evidence

- [ ] `cd play && npm run typesafe-i18n && npm run typecheck && npm run svelte-check && npm run lint && npm run pretty-check && npm run i18n:check && npm test -- --run`
- [ ] `cd back && npm run typecheck && npm run lint && npm test -- --run`
- [ ] `cd map-storage && npm run typecheck && npm run lint && npm test -- --run`
- [ ] Affected user flow verified in browser / runtime

Commands run and observed output:

```text
```

## Risk & Escalation Paths

- [ ] Touches auth, secrets, or permissions
- [ ] Touches database/WAM persistence or migrations
- [ ] Touches tests, CI workflows, or agent rules (`CODEOWNERS` paths)

## Rollback Notes

- How to revert safely if needed:
