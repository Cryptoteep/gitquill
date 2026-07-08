import type { ConventionalType, ParsedConventionalCommit } from "../types.js";

/**
 * Parsing & formatting helpers for Conventional Commits.
 * Spec: https://www.conventionalcommits.org/en/v1.0.0/
 */

const TYPE_ALIASES: Record<string, ConventionalType> = {
  feature: "feat",
  bugfix: "fix",
  bug: "fix",
  hotfix: "fix",
  documentation: "docs",
  doc: "docs",
  formatting: "style",
  cleanup: "refactor",
  optimisation: "perf",
  optimization: "perf",
  testing: "test",
  tests: "test",
  dependency: "build",
  dependencies: "build",
};

const VALID_TYPES: ConventionalType[] = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert",
];

const HEADER_RE =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|feature|bugfix|bug|hotfix|documentation|doc|formatting|cleanup|optimisation|optimization|testing|tests|dependency|dependencies)(?:\(([^)]+)\))?(!)?:\s*(.+)$/i;

/** Parse a commit subject line into its Conventional Commit parts. */
export function parseConventional(subject: string): ParsedConventionalCommit | null {
  const match = subject.trim().match(HEADER_RE);
  if (!match) return null;
  const rawType = match[1].toLowerCase();
  const type = TYPE_ALIASES[rawType] ?? (rawType as ConventionalType);
  if (!VALID_TYPES.includes(type)) return null;
  return {
    type,
    scope: match[2] || undefined,
    breaking: match[3] === "!",
    description: match[4].trim(),
  };
}

/** Human-friendly label per type, used in release notes. */
export const TYPE_LABELS: Record<ConventionalType, string> = {
  feat: "✨ Features",
  fix: "🐛 Bug Fixes",
  perf: "⚡ Performance",
  refactor: "♻️ Refactor",
  docs: "📚 Documentation",
  style: "🎨 Style",
  test: "🧪 Tests",
  build: "📦 Build",
  ci: "🤖 CI",
  chore: "🔧 Chores",
  revert: "⏪ Reverts",
};

/** Order in which types appear in release notes (most impactful first). */
export const TYPE_ORDER: ConventionalType[] = [
  "feat",
  "perf",
  "fix",
  "refactor",
  "revert",
  "docs",
  "test",
  "build",
  "ci",
  "style",
  "chore",
];

/** Truncate a subject line to a max length, keeping it readable. */
export function clampSubject(subject: string, max: number): string {
  if (subject.length <= max) return subject;
  const ellipsis = "…";
  return subject.slice(0, Math.max(0, max - ellipsis.length)).trimEnd() + ellipsis;
}

/** Format a parsed commit back into a header string. */
export function formatHeader(c: ParsedConventionalCommit): string {
  const scope = c.scope ? `(${c.scope})` : "";
  const bang = c.breaking ? "!" : "";
  return `${c.type}${scope}${bang}: ${c.description}`;
}
