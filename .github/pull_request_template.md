## Summary

<!-- What changed and why? Link related issues. -->

## Checklist

- [ ] Focused change with tests for behaviour changes
- [ ] `cargo fmt --all -- --check` passes
- [ ] `cargo clippy --workspace --all-targets --all-features --locked -- -D warnings` passes
- [ ] `cargo test --locked -p ultron-core -p ultron-cli` passes
- [ ] In `apps/desktop`: `npm ci`, `npm run lint`, `npm run build` and `npm test` pass
- [ ] If `apps/website` changed: `npm ci`, `npm run lint`, `npm run build` and `npm run validate` pass in that folder
- [ ] Documentation / `CHANGELOG.md` updated when needed
- [ ] No secrets, local caches, generated artifacts or real customer documents included

## Visual or content changes

<!-- Screenshots, before/after notes, or the pages affected. Remove if not applicable. -->

## Notes for reviewers

<!-- Breaking changes, migration notes, release implications or follow-up work. -->
