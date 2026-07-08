# Changelog

All notable changes to **gitquill** are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] — 2025-07-08

### ✨ Features

- **Repo-local `.gitquill.json` overrides** — `gitquill config init` writes a
  starter override; any field set there wins over the global config so teams
  can share a preferred model/language/diff cap. (`config init [--force]`)
- **`commit --type <t>` / `--scope <s>` hints** — steer the generated message
  without editing it afterwards.
- **`commit --max-diff <n>`** — override the staged-diff size cap per run.
- **`release --tag <v>`** — label the notes with a version/tag (replaces the
  old `--version`, which collided with the global CLI version flag).
- **`release --no-header`** — suppress the deterministic `# project — version`
  header.
- Deterministic release-notes header: the output now always starts with a
  clean `# project — version` (or `(unreleased)`) line unless `--no-header`.
- New config fields: `commit.maxDiff`, `release.header` (backfilled on load).
- **Unit tests** (vitest, 36 tests) covering `conventional.ts`, `prompts.ts`,
  `ai.ts` error paths, and `config.ts` loading/merging/overrides.
- **E2E test suite** (`test/e2e.sh`, 30 assertions) exercising every command
  against a mock OpenAI-compatible server (`test/mock-server.ts`).
- CI now runs typecheck + lint + unit tests + build + e2e on Node 18/20/22.

### 🐛 Bug Fixes

- **`--non-conventional` was silently ignored.** Commander treated it as a
  standalone flag (`nonConventional`) instead of negating `conventional`, so
  Conventional Commits formatting was always on. Renamed to `--no-conventional`
  (the standard commander negation idiom, matching `--no-body`).
- **`release --version <v>` aborted and printed the program version.** The
  subcommand option collided with the global `--version` flag; commander
  intercepted it at the top level and exited. Renamed to `--tag <v>`.

### 🛠️ Internal

- Config layering: defaults → global (`~/.gitquill/config.json`) → repo-local
  (`.gitquill.json`), with a partial zod schema for the override.
- Cleaner `interactive.ts` (removed a no-op `spawn` path).
- `package.json` gains `test` / `test:watch` / `test:e2e` scripts.

## [0.1.0] — 2025-07-08

### ✨ Features

- Initial public release of gitquill.
- `gitquill commit` — AI-generated Conventional Commits messages from staged
  diffs, with `--all`, `--edit`, `--dry-run`, `--yes`, `--language` and
  `--non-conventional` flags.
- `gitquill release` — Markdown release notes from a commit range, with
  `--from`, `--to`, `--version`, `--flat`, `--no-contributors`, `--out`.
- `gitquill config` — `show`, `path`, `set`, `provider <preset>`, `reset`.
  Presets: `ollama`, `openai`, `groq`, `openrouter`, `lmstudio`.
- `gitquill doctor` — local setup diagnostics (Node, git, repo, provider).
- Privacy-first default provider: local Ollama (`qwen2.5-coder:7b`).
- Truncation guard for very large diffs (>20 000 chars).

[Unreleased]: https://github.com/Cryptoteep/gitquill/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/Cryptoteep/gitquill/releases/tag/v0.2.0
[0.1.0]: https://github.com/Cryptoteep/gitquill/releases/tag/v0.1.0
