# Linting & Formatting

Run these commands from inside the package directory you changed (for example `play/`, `back/`, `map-storage/`, or `libs/map-editor/`), not from the repository root:

```bash
npm run typecheck
npm run lint
npm run lint-fix
npm run pretty
npm run pretty-check
```

Notes:
- From the repository root, only `generate-env-docs`, `check-env-docs`, `e2e:report`, `prepare`, and `postinstall` are defined in `package.json`.
- `npm run svelte-check` is for the `play/` project only.
- Full-project typecheck and lint can be slow (linting can take ~20 minutes). Consider:

```bash
npx lint-staged
```
