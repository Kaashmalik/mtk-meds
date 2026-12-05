# Contributing

## Set up

Node ≥ 22 and pnpm 12. See the [developer quick start](README.md#developer-quick-start).

```bash
pnpm install
pnpm check        # typecheck + lint + unit tests in every package
pnpm db:test      # migrations + RLS and integrity gates (PGlite)
```

## Rules that are easy to break

- **Money is integer paisa.** Never floats; format with `formatPKR` / the storefront's `rs()`.
- **Business rules live in `packages/domain`** (pure, browser-safe, fully tested). Apps call them; they do not re-implement them.
- **The database decides access.** New tables get RLS and a gate test in `supabase/tests`. Routes run queries as the user, not as the service role.
- **Migrations are forward-only.** Never edit an applied file; add a new one.
- **Stock and money are append-only.** Corrections are new entries, never updates or deletes.
- **Safety first on the counter:** controlled medicines are blocked, look-alike names stay marked, held and recalled batches cannot be sold. A change that weakens any of these needs a pharmacist's review.
- **No Rx or patient data in logs, URLs or error messages.**
- **Docs follow the [conventions](README.md#documentation-conventions):** absolute dates, labelled numbers, no overclaiming. Update [docs/api.md](docs/api.md) with any route change and [.env.example](.env.example) with any new variable.
- **Photos on the marketing site** need a licence record in `apps/web/lib/photo-credits.json`; the test fails without one.

## Pull requests

- Branch from `main`; one topic per pull request.
- CI must be green: typecheck, lint, unit, DB gates on PostgreSQL 17, both Next builds, counter JS budget, container build.
- Material product or policy changes go into [DECISIONS.md](DECISIONS.md) first.
- Add a line under *Unreleased* in [CHANGELOG.md](CHANGELOG.md).

## Commits

- Author: **Muhammad Kashif &lt;kaash0542@gmail.com&gt;** (the repository's git user). Commits made with AI coding tools use this author too.
- **No `Co-Authored-By:` lines** or other tool attribution in commit messages or pull request descriptions.
- Message style: `type(scope): summary` (`feat`, `fix`, `docs`, …), then a short body saying what changed and why.
