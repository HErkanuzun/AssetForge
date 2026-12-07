# Contributing to AssetForge

Thanks for helping! Bug reports, ideas, documentation, translations and code are all welcome. Issues and pull requests can be written in **English or Turkish**.

## Before you start

- **Bugs:** open an issue with the bug report form. Attach the steps, what you expected, and the AssetForge version (Settings → About).
- **Features:** open an issue first so we can agree on the approach before you write code.
- **Security problems:** do not open a public issue. Follow [SECURITY.md](SECURITY.md).
- Be kind: this project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

Requirements: Windows 10/11, Node.js 24, Git. Python 3.11 with `ruff` is only needed if you change the Python scripts.

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev      # app with hot reload
npm run check    # typecheck, lint, format check and tests: run this before every pull request
```

Other useful commands:

| Command | What it does |
|---|---|
| `npm test` / `npm run test:watch` | Vitest unit tests in `tests/` |
| `npm run lint` | oxlint on `src/` and `tests/` |
| `npm run format` | Prettier on the whole repository |
| `npm run lint:py` | ruff on the Blender, Unreal and Kimodo Python scripts |
| `npm run notices` | Regenerates `THIRD_PARTY_NOTICES.md` — run it after adding, removing or updating dependencies (CI checks it) |
| `npm run dist` | Windows installer in `dist/` |

### Live Unreal tests

These tests run against a real Unreal Editor (UE 5.8) and are skipped unless you turn them on.

The content and end-to-end tests open their own editor on a throwaway blank project (under `AF_UE_TMP`, default `D:\GameDev` or the system temp folder) and delete it afterwards:

| Command | What it checks |
|---|---|
| `AF_CONTENT_LIVE=1 npx vitest run tests/content.live.test.ts` | Every content type through the Unreal Export node (sound, music, VFX, UI, Paper2D, materials, characters, kits, terrain), then region lighting and scatter, and that nothing is left unsaved (about 5 minutes) |
| `AF_SLICE_LIVE=1 npx vitest run tests/slice.live.test.ts` | The whole path: asset → import → gameplay → UI → Play in Editor → packaged Win64 build (about 30 minutes) |

`AF_CONTENT_KEEP=1` keeps the throwaway project for a look. The content test gives its editor its own Unreal MCP port (`AF_CONTENT_MCP_PORT`, default 8131), so other open editors are not touched.

`AF_UE_LIVE=1 npx vitest run tests/gameplay.live.test.ts` uses the editor you already have open: it builds the game data and gameplay Blueprints in `/Game/__AFTest` and deletes that folder at the end.

## Code guidelines

- **TypeScript everywhere** in `src/`. Shared types live in `src/shared/types.ts`.
- **Keep logic testable.** Pure functions (math, graph, parsing) go in modules without Electron imports and get tests in `tests/`. In tests, `electron` is replaced by `tests/stubs/electron.ts`.
- **New AI service:** add a node definition in `src/shared/nodes.ts` and an executor in `src/main/engine/executors.ts`. The template tests check that every built-in pipeline still connects valid ports.
- **Python scripts** in `resources/python` run inside Blender or the Unreal Editor (Python 3.11). Do not add third-party packages there.
- **License header:** every source file starts with `SPDX-License-Identifier: AGPL-3.0-only` (a test checks this).
- **UI text** is Turkish and English: write it as `L('Türkçe', 'English')` from `src/shared/i18n.ts`. Talk to us in an issue before adding another language.

## Pull requests

1. Fork, create a branch from `main`, and keep the change focused on one thing.
2. Add or update tests for logic changes.
3. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
4. Run `npm run check`.
5. Open the pull request and tick the CLA box in the template.

### What happens after you open it

- **CI** runs `npm run check` and a build on Windows. Pull requests from forks get a read-only token and no secrets.
- **An automatic check** (`scripts/pr-triage.mjs`) reads the diff, never runs it, and posts one comment with labels: `triage: low risk`, `triage: review` or `triage: sensitive`, a `size:` label, and `needs CLA` or `conflicts` when they apply. Changes to workflows, build scripts, tool configs, the preload, the web server, security, settings, the updater or install hooks are always `sensitive`. The comment is updated on every push.
- **The maintainer reviews and merges.** No pull request is merged automatically, from a person or from Dependabot. Dependabot's updates wait at least a week after release and are merged by hand after review.

### Contributor License Agreement

AssetForge is dual-licensed (AGPL-3.0 and commercial, see [COMMERCIAL.md](COMMERCIAL.md)). To make that possible, contributions are accepted under the [Contributor License Agreement](CLA.md). You keep the copyright in your work. The pull request template has a checkbox for it.

## Releases (maintainers)

```bash
npm version 0.4.3 -m "Release v%s"   # updates READMEs, ROADMAP, llms.txt and CHANGELOG, commits and tags
git push origin main v0.4.3          # CI builds the installer and publishes the release with the CHANGELOG notes
```

Pre-releases come from the `development` branch (`npm run release:pre`, tags `vX.Y.Z-dev.N`); stable installs never
update to them. See [docs/RELEASING.md](docs/RELEASING.md#branches-and-pre-releases).

### Repository settings the pull request automation expects (maintainers)

- **Settings → Actions → General → Workflow permissions:** keep "Read repository contents" (the workflows ask for more where they need it).
- **Settings → Actions → General → Fork pull request workflows:** "Require approval for first-time contributors" (the default) or stricter.
- **Settings → Rules → Rulesets → `main`:** block force pushes and deletion. Do not require status checks: the Dependabot job adds a notices commit that has no check run of its own, so a required check would block it.
- Every action in `.github/workflows/` is pinned to a full commit SHA with its version in a comment (`@<sha> # v7.0.1`), and tools installed with pip carry an exact version; `tests/workflows.test.ts` fails otherwise. Dependabot proposes new SHAs monthly; check the release notes before merging one.
- To try the triage on any pull request without posting: `node scripts/pr-triage.mjs <number> --dry-run`.
