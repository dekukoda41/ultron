## Summary

<!-- What changed and why? Link related issues. -->

## Checklist

- [ ] Focused change with tests for behaviour changes
- [ ] `cargo fmt --all -- --check` passes
- [ ] `cargo clippy --workspace --all-targets --all-features -- -D warnings` passes
- [ ] `cargo test -p ultron-core -p ultron-cli` passes
- [ ] In `apps/desktop`: `npm run lint`, `npm run build` and `npm test` pass
- [ ] Documentation / `CHANGELOG.md` updated when needed
- [ ] No secrets, local caches, generated artifacts or real customer documents included

## Notes for reviewers

<!-- Breaking changes, migration notes, screenshots or follow-up work. -->
