# agents

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles with default strings (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Repository map

| Path          | Contents                                                              |
| :------------ | :-------------------------------------------------------------------- |
| `agents/`     | Active Agent records, one JSON file per product                       |
| `deprecated/` | Archived identifiers; excluded from builds, identifiers stay reserved |
| `icons/`      | `icons/<Agent id>/{color,light,dark}.svg` icon variants               |
| `schema/`     | JSON Schema contracts for Agent, Merged dataset, and By-vendor index  |
| `scripts/`    | Build pipeline and Link checker, run with Node native TypeScript      |
| `tests/`      | `node:test` suite for the pipeline, packaging, and workflows          |
| `site/`       | Private Pages workspace (`@agent-nota/agents-site`)                   |
| `docs/adr/`   | Architecture Decision Records                                         |

## Commands

```bash
pnpm install
pnpm check            # validate records without writing dist
pnpm test             # node --test
pnpm build            # write dist artifacts
pnpm exec tsc --noEmit
pnpm run lint
pnpm run format:check
pnpm site:dev         # build the static mirror and start the Pages site
```

## Release note

Versions and releases use `changesets/action` v2 on pushes to `main`. The workflow skips version `0.0.0`; do not merge the release PR before M2. See `docs/adr/0008-release-automation.md`.
