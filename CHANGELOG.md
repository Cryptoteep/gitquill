# Changelog

All notable changes to **gitquill** are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/Cryptoteep/gitquill/commits/main
