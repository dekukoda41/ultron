# Governance

ULTRON is a small, maintainer-led open-source project. This document explains how decisions are made today, without
promising a corporate structure the project does not have.

## Roles

- **Maintainers** review and merge contributions, manage releases, and own the security response process. The current
  maintainer is listed in [CODEOWNERS](.github/CODEOWNERS) and `AUTHORS`.
- **Contributors** propose changes through pull requests and help triage issues. Any contributor with a sustained,
  constructive record may be invited to become a maintainer.

## How decisions are made

- Day-to-day fixes and improvements are decided in pull requests, based on technical merit, tests and fit with the
  architecture rules in [AGENTS.md](AGENTS.md).
- Larger changes (new providers, storage formats, dependency foundations, breaking config changes) start as an issue
  describing the problem, alternatives and trade-offs before code is written.
- Maintainers aim for lazy consensus. When consensus is not reached, the maintainer responsible for the affected area
  makes the call and records the reasoning in the issue or pull request.

## Protected branches and releases

- `main` is protected: changes land through pull requests with the required CI checks passing.
- Releases are cut from version tags (`v<version>`) on `main` by a maintainer. The release workflow verifies that
  the tag is on `main`, builds native platform artifacts, attests their provenance and creates a draft GitHub release
  for review before it is published.
- Security reports are handled privately as described in [SECURITY.md](SECURITY.md).

## Changing this document

Governance changes are made like any other change: a pull request on `main`, reviewed by the current maintainers.
