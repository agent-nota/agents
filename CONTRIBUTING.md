# Contributing to @agent-nota/agents

This guide explains how to add or update AI Agent records and verify your changes locally before opening a pull request.

## Prerequisites

- **Node.js 24** and **pnpm** (pinned via [mise.toml](./mise.toml) and `package.json`'s `packageManager` field). If you use `mise`, run `mise install` to activate both automatically.

Install dependencies and run validation to confirm your environment is ready:

```bash
pnpm install
pnpm check
```

## One-file-per-Agent workflow

Every Agent lives in its own JSON file under `agents/<id>.json` (for example [agents/claude-code.json](./agents/claude-code.json), [agents/codex.json](./agents/codex.json), and [agents/gemini-cli.json](./agents/gemini-cli.json)).

- **One file per product**: Group all Surfaces (`cli`, `ide`, `desktop`, `web`) of the same product into one file rather than splitting by interface (see [ADR-0004](./docs/adr/0004-product-level-agent-identity.md)). Put legacy or surface-specific identifiers such as `codex-cli` in `identity.aliases`.
- **Filename equals `id`**: Use lowercase kebab-case matching `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`. The filename stem must match the top-level `id` field.
- **Source of truth only**: Commit source files under `agents/` and schemas under `schema/`. Do not commit generated artifacts under `dist/` (see [ADR-0005](./docs/adr/0005-build-artifacts-not-committed.md)).

## Add or update an Agent

1. Read [GLOSSARY.md](./GLOSSARY.md) and the Architecture Decision Records (ADRs) under `docs/adr/` so your terminology and scope match the registry.
2. Verify every path, Scope, format, and Precedence rule against current official vendor documentation. Record only Configuration facts; leave out Permission semantics ([ADR-0002](./docs/adr/0002-permission-semantics-out-of-scope.md)) and internal configuration-file structure ([ADR-0003](./docs/adr/0003-location-only-config-metadata.md)).
3. Create `agents/<id>.json` (or edit an existing Agent file) with `"$schema": "../schema/agent.schema.json"` at the top so your editor validates against [schema/agent.schema.json](./schema/agent.schema.json). Use [agents/claude-code.json](./agents/claude-code.json), [agents/codex.json](./agents/codex.json), or [agents/gemini-cli.json](./agents/gemini-cli.json) as concrete examples.
4. Add icon variants under `icons/<id>/{color,light,dark}.svg` and reference them from the record's `icon` object (see [Icons](#icons)). The current exemplars use vendor marks; product-specific marks should replace them when available.
5. Set `last_verified` (`YYYY-MM-DD`) on `identity` and on each Section you add or update. Omit any optional Section (`context`, `mcp`, `skills`, `configuration`) that has no documented Location.
6. Format your changes and run the local verification commands below before opening a pull request.

### Example Agent record

Only `id` and `identity` are required at the top level. This starter record also illustrates optional `description`, `aliases`, and a `configuration` Section with `precedence`:

```json
{
  "$schema": "../schema/agent.schema.json",
  "id": "example-agent",
  "identity": {
    "vendor": {
      "id": "example-vendor",
      "name": "Example Vendor"
    },
    "display_name": "Example Agent",
    "description": "Short human-readable description.",
    "status": "active",
    "aliases": [],
    "surfaces": ["cli"],
    "platforms": ["darwin", "linux", "win32"],
    "links": {
      "official": "https://example.com/agent",
      "docs": "https://example.com/docs"
    },
    "last_verified": "2026-11-25"
  },
  "icon": {
    "color": "icons/example-agent/color.svg",
    "light": "icons/example-agent/light.svg",
    "dark": "icons/example-agent/dark.svg"
  },
  "configuration": {
    "precedence": ["project", "user"],
    "links": {
      "docs": "https://example.com/docs/configuration"
    },
    "last_verified": "2026-11-25",
    "locations": [
      {
        "scope": "project",
        "kind": "file",
        "format": "json",
        "paths": {
          "default": ".example/settings.json"
        },
        "surfaces": ["cli"]
      },
      {
        "scope": "user",
        "kind": "file",
        "format": "json",
        "paths": {
          "default": "~/.example/settings.json",
          "win32": "%USERPROFILE%\\.example\\settings.json"
        },
        "surfaces": ["cli"]
      }
    ]
  }
}
```

## Required and optional fields

[schema/agent.schema.json](./schema/agent.schema.json) (JSON Schema draft 2020-12) is the single source of truth for Agent records and rejects unknown properties (`additionalProperties: false`). Write all data values in English.

### Top-level Agent record

| Field                                       | Required                         | Rules                                                                                 |
| :------------------------------------------ | :------------------------------- | :------------------------------------------------------------------------------------ |
| `$schema`                                   | No (recommended in source files) | Use `"../schema/agent.schema.json"` in `agents/*.json`                                |
| `id`                                        | Yes                              | Lowercase kebab-case (`^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`), matching the filename stem  |
| `identity`                                  | Yes                              | Product identity object                                                               |
| `icon`                                      | No                               | `{ color?, light?, dark? }` paths under `icons/`; the integrity test requires `color` |
| `context`, `mcp`, `skills`, `configuration` | No                               | Configuration Section objects; omit any Section without a documented Location         |

### `identity` object

| Field           | Required | Rules                                                                                                                                      |
| :-------------- | :------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor`        | Yes      | `{ id, name }`, where `vendor.id` is lowercase kebab-case and `vendor.name` is a non-empty string                                          |
| `display_name`  | Yes      | Non-empty product display name                                                                                                             |
| `description`   | No       | Short human-readable summary                                                                                                               |
| `status`        | Yes      | One of `active`, `deprecated`, `discontinued`                                                                                              |
| `aliases`       | No       | Array of unique lowercase kebab-case identifiers; must not duplicate any Alias or collide with any Agent `id`                              |
| `surfaces`      | Yes      | Non-empty unique array from `cli`, `ide`, `desktop`, `web`                                                                                 |
| `platforms`     | Yes      | Non-empty unique array from `darwin`, `linux`, `win32`                                                                                     |
| `links`         | Yes      | Requires `official` and `docs`; optional `github`, `changelog`, `other` (`[{ title, url }]`); URLs must start with `http://` or `https://` |
| `last_verified` | Yes      | ISO date `YYYY-MM-DD`                                                                                                                      |

### Configuration Section (`context`, `mcp`, `skills`, `configuration`)

| Field           | Required | Rules                                                                                                                                                                                                                        |
| :-------------- | :------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locations`     | Yes      | Non-empty array of Location objects                                                                                                                                                                                          |
| `links`         | Yes      | Requires `docs`; optional `official`, `github`, `changelog`, `other`                                                                                                                                                         |
| `last_verified` | Yes      | ISO date `YYYY-MM-DD`                                                                                                                                                                                                        |
| `precedence`    | No       | Unique array of Scopes ordered highest to lowest; when present, must include every `scope` used in `locations`. Omit when the product has no single linear scope precedence (for example Codex `skills` or `configuration`). |
| `description`   | No       | Short human-readable summary                                                                                                                                                                                                 |

`precedence` records the official highest-to-lowest order. It is data, not a display detail: the build never sorts or normalizes it, and validation only checks that entries are unique, known Scopes and cover every `scope` used in `locations`.

### Location object

| Field         | Required    | Rules                                                                                                                                  |
| :------------ | :---------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `scope`       | Yes         | One of `managed`, `user`, `project`, `project_local`                                                                                   |
| `kind`        | Yes         | One of `file`, `directory`                                                                                                             |
| `format`      | Conditional | **Required** when `kind` is `file` (`json`, `jsonc`, `toml`, `yaml`, `markdown`, `text`, `other`); **omit** when `kind` is `directory` |
| `paths`       | Yes         | Requires `default` (non-empty string); optional `darwin`, `linux`, `win32` overrides                                                   |
| `surfaces`    | Yes         | Non-empty unique array from `cli`, `ide`, `desktop`, `web`                                                                             |
| `description` | No          | Short human-readable summary                                                                                                           |

### Icons

- Store icons under `icons/<Agent id>/`, using `color.svg`, `light.svg`, and `dark.svg`. The directory name must match the Agent identifier.
- `color` should use the official artwork and official colors. If the official mark is monochrome, keep it monochrome; do not fabricate a color version.
- `light` is for light backgrounds and should be overall dark; `dark` is for dark backgrounds and should be overall light. Missing variants fall back to `color`.
- Use SVG assets with a 1024×1024 canvas and `viewBox="0 0 1024 1024"`. Keep artwork centered.
- Icon paths in records must stay under `icons/`; the build rejects absolute paths, `../` escapes, missing files, and directories.
- Do not keep unreferenced icon files under `icons/`. The dataset integrity test fails on them.
- Product names and logos are trademarks of their owners. The MIT license covers the metadata and code, not third-party marks.

### Deprecated archive

When a product should leave the active dataset, move its record to `deprecated/<id>.json`. Archived records are excluded from `agents.json`, `by-vendor.json`, and the npm package entry points, and the build does not parse them. Their identifiers remain reserved: adding an active record with the same filename stem fails with `ARCHIVED_ID_REUSED`.

Use `identity.status: "deprecated"` or `"discontinued"` only for products that remain in the active dataset but have changed lifecycle status. Moving a record to `deprecated/` is the stronger, irreversible signal.

### Fields intentionally absent

Do not add any of the following fields; schema validation rejects them:

- **`notes`**: Use `description` for short human-readable explanations.
- **`scope_label`**: Use the controlled `scope` vocabulary (`managed`, `user`, `project`, `project_local`) instead of vendor-specific labels such as "Global" or "Workspace". Put any vendor-specific nuance in `description`.
- **`schema_version`**: Never include `schema_version` in an Agent file or dataset schema. Schema references use `$schema`, and schema breaking changes use the npm package semantic version (see [ADR-0001](./docs/adr/0001-merged-dataset-keyed-by-agent-id.md)).

## Path conventions and expansion rules

Follow these conventions when authoring `location.paths`:

- Always set `paths.default`. Add `darwin`, `linux`, or `win32` only when a Platform differs from `default` (or to make Platform-specific managed locations explicit, as in the exemplar Agents).
- **Home directories**: Use `~/` on POSIX paths (`default`, `darwin`, `linux`), such as `"~/.claude/settings.json"`. On `win32`, use `%USERPROFILE%\...` (escaped in JSON as `"%USERPROFILE%\\.claude\\settings.json"`). Consumers expand leading `~` to the POSIX home directory and `%USERPROFILE%` to the Windows profile directory.
- **Other Windows environment variables**: When official Windows docs reference system environment variables such as `%ProgramData%` (escaped in JSON as `"%ProgramData%\\OpenAI\\Codex\\requirements.toml"`), record them verbatim; consumers expand `%VAR%` placeholders on Windows.
- **Project-relative paths**: Omit leading `/` or `./` (for example `CLAUDE.md`, `.mcp.json`, `.agents/skills`). Consumers resolve these relative to the project or workspace root.
- **Absolute system paths**: Use absolute paths starting with `/` on POSIX or a drive letter / `%ProgramData%` on Windows for machine-wide `managed` Locations.
- **Vendor-defined managed paths**: When official documentation defines a legacy managed location under the user profile (for example Codex `managed_config.toml` on Windows), record the documented path verbatim and keep `scope: "managed"`; do not rewrite it to `%ProgramData%`.
- Validation never checks whether documented paths exist on your machine.

## Validation, testing, and build commands

| Command                  | Purpose                                                                                                                                                                                         |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`             | Validates every `agents/*.json` file against the schema and pipeline invariants (filename, cross-file uniqueness, precedence coverage, icons, and archived identifiers) without writing `dist/` |
| `pnpm test`              | Runs the `node:test` suite (pipeline, icons and archive, npm package contract and consumer TypeScript check, link checker, and CI workflow guardrails)                                          |
| `pnpm build`             | Runs validation and writes deterministic artifacts to `dist/` (`agents.json`, `by-vendor.json`, `agents/*.json`, `schema/*.json`, `index.js`, and schema-generated `index.d.ts`)                |
| `pnpm exec tsc --noEmit` | Runs TypeScript type checking                                                                                                                                                                   |
| `pnpm format`            | Formats source, JSON, and Markdown files with `oxfmt`                                                                                                                                           |
| `pnpm format:check`      | Checks formatting without modifying files                                                                                                                                                       |
| `pnpm lint`              | Lints TypeScript code with `oxlint`                                                                                                                                                             |
| `pnpm check-links`       | Verifies that Links in `agents/*.json` respond over HTTP (non-blocking scheduled check in CI)                                                                                                   |
| `pnpm site:test`         | Runs the Vitest suite for the Pages site workspace                                                                                                                                              |
| `pnpm site:build`        | Builds the static mirror and the production Pages site                                                                                                                                          |
| `pnpm site:dev`          | Starts the Pages site locally after building the static mirror                                                                                                                                  |

To run the same blocking checks that pull-request CI runs (see [.github/workflows/ci.yml](./.github/workflows/ci.yml)):

```bash
pnpm run lint && pnpm run format:check && pnpm exec tsc --noEmit && pnpm run check && pnpm test && pnpm run build
```

### Invariants checked by `pnpm check`

In addition to JSON parsing (`INVALID_JSON`) and strict JSON Schema validation (`SCHEMA_VALIDATION_ERROR`), `pnpm check` enforces single-file and cross-file invariants:

- `INVALID_FILENAME` (per file): Filenames in `agents/` must be lowercase kebab-case.
- `FILENAME_ID_MISMATCH` (per file): The filename stem must equal the top-level `id`.
- `MISSING_PRECEDENCE_COVERAGE` (per file): When a Section specifies `precedence`, it must include every `scope` used by that Section's `locations`.
- `DUPLICATE_ID` (cross-file): Every Agent `id` must be unique across `agents/`.
- `DUPLICATE_ALIAS` (cross-file): Every entry in `identity.aliases` must be unique across `agents/`.
- `ALIAS_ID_COLLISION` (cross-file): No Alias may collide with any Agent `id`.
- `ARCHIVED_ID_REUSED` (cross-file): An active record may not reuse a filename stem archived under `deprecated/`.
- `ICON_PATH_INVALID` (per file): Icon paths must stay under `icons/` and may not be absolute.
- `ICON_NOT_FOUND` / `ICON_NOT_FILE` (per file): Icon paths must resolve to readable files.
- `ARCHIVE_DIR_ERROR`: The `deprecated/` directory must be readable when it exists; a missing directory is tolerated.

## Site

The private `site/` workspace builds the GitHub Pages catalog. It consumes the root package through the workspace dependency, mirrors `agents.json`, `by-vendor.json`, `agents/*.json`, `schema/*.json`, and referenced `icons/**` into `site/public`, and never changes the published data contract. The default base path is `/agents/`; set `SITE_BASE=/` when deploying at a domain root.

Run site checks before opening a pull request that touches `site/`:

```bash
pnpm --filter @agent-nota/agents-site run lint
pnpm --filter @agent-nota/agents-site run format:check
pnpm --filter @agent-nota/agents-site run typecheck
pnpm --filter @agent-nota/agents-site run test
pnpm site:build
```

## Release

Versions and changelogs are managed with Changesets. For a user-visible change, run `pnpm changeset`, choose the semver bump, and commit the generated `.changeset/*.md` file. Do not edit `version` in `package.json` or `CHANGELOG.md` by hand.

The [release workflow](./.github/workflows/release.yml) follows the `changesets/action` v2 flow:

1. A push to `main` runs `select-mode`. Pending changesets open a release PR through `changesets/action/version` using the `CHANGESETS_TOKEN` secret.
2. Merging the release PR bumps the package, updates `CHANGELOG.md`, and leaves no pending changesets.
3. The next push to `main` runs `pack`, `publish`, and then `deploy-pages`. Publishing uses npm Trusted Publishing (OIDC), so the workflow needs `id-token: write` and no `NPM_TOKEN`.
4. The `pack` job skips version `0.0.0`, so early pushes to `main` do not publish a placeholder.

The first release, 0.1.0, is planned after M2. Until then, leave the release PR unmerged. The first publish also requires the npm package or Trusted Publisher to exist; see the npm Trusted Publishing setup before releasing.

## Glossary and ADRs

- [GLOSSARY.md](./GLOSSARY.md): Canonical domain vocabulary (Chinese).
- [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md): Simplified Chinese version of this guide.
- [ADR-0001: Merged dataset keyed by Agent identifier](./docs/adr/0001-merged-dataset-keyed-by-agent-id.md)
- [ADR-0002: Permission semantics out of scope](./docs/adr/0002-permission-semantics-out-of-scope.md)
- [ADR-0003: Location-only configuration metadata](./docs/adr/0003-location-only-config-metadata.md)
- [ADR-0004: Product-level Agent identity](./docs/adr/0004-product-level-agent-identity.md)
- [ADR-0005: Build artifacts not committed](./docs/adr/0005-build-artifacts-not-committed.md)
- [ADR-0006: Agent icons](./docs/adr/0006-agent-icons.md)
- [ADR-0007: Site workspace and Pages release](./docs/adr/0007-site-workspace-and-pages-release.md)
- [ADR-0008: Release automation](./docs/adr/0008-release-automation.md)
- [ADR-0009: Native TypeScript toolchain](./docs/adr/0009-native-typescript-toolchain.md)
