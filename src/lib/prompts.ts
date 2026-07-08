import type { CommitEntry } from "../types.js";

/**
 * Prompt templates. Kept in one place so prompt engineering is reviewable
 * and tweakable without touching command logic.
 *
 * Design goals for these prompts:
 *  - Be explicit about the output format (the parser is strict).
 *  - Ask for a single line first, optional body second, separated by a blank line.
 *  - Discourage hedging, prefixes, markdown, and code fences.
 *  - Encourage describing the *why* and impact, not a rehash of the diff.
 */

export function commitSystemPrompt(opts: {
  conventional: boolean;
  language: string;
  typeHint?: string;
  scopeHint?: string;
}): string {
  const conventionalClause = opts.conventional
    ? `Use the Conventional Commits format for the subject line: "<type>(<scope>): <description>". Valid types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert. Include a scope only when it genuinely helps. Add "!" before the colon only when the change introduces a breaking change.`
    : `Write a concise imperative subject line (e.g. "Add retry logic to webhook client"). Do not prefix with a type.`;

  const hintClauses: string[] = [];
  if (opts.typeHint) {
    hintClauses.push(
      `- The user has hinted the type should be "${opts.typeHint}". Use it unless it is clearly wrong.`,
    );
  }
  if (opts.scopeHint) {
    hintClauses.push(
      `- The user has hinted the scope should be "${opts.scopeHint}". Prefer it for the (scope) part.`,
    );
  }

  return [
    `You are an expert software engineer writing a git commit message.`,
    conventionalClause,
    `Rules:`,
    `- Describe WHAT and WHY changed, not line-by-line WHAT the diff contains.`,
    `- Use the imperative mood ("Add" not "Added").`,
    `- Lowercase the first letter of the description, no trailing period.`,
    `- Do not mention the author, filenames in isolation, or trivial details.`,
    `- Do not wrap output in code fences or quotes.`,
    `- Output the subject line first. If the change is non-trivial, add a blank line then a short body (2-4 bullet lines, each starting with "- ").`,
    ...hintClauses,
    `- Write the message in ${opts.language}.`,
  ].join("\n");
}

export function commitUserPrompt(diff: string, opts: {
  maxLength: number;
  emitBody: boolean;
}): string {
  const bodyClause = opts.emitBody
    ? `Include a body for non-trivial changes; omit it for tiny changes.`
    : `Output ONLY the subject line. Do not include a body.`;
  return [
    `Subject line must be at most ${opts.maxLength} characters.`,
    bodyClause,
    ``,
    `Staged diff:`,
    ``,
    diff,
  ].join("\n");
}

export function releaseSystemPrompt(opts: {
  groupByType: boolean;
  includeContributors: boolean;
  language: string;
}): string {
  const groupClause = opts.groupByType
    ? `Group entries under Conventional Commit type headings ("✨ Features", "🐛 Bug Fixes", etc.). Skip empty groups.`
    : `List changes as a flat bullet list ordered by importance.`;
  const contributorClause = opts.includeContributors
    ? `Append contributor names in parentheses where meaningful, e.g. "- Add webhook retries (@alice)".`
    : `Do not include contributor names.`;
  return [
    `You are a release manager writing release notes in Markdown.`,
    groupClause,
    contributorClause,
    `Rules:`,
    `- Synthesize related commits into clear, user-facing bullets.`,
    `- Use past tense ("Added", "Fixed").`,
    `- Highlight breaking changes with a "⚠️ Breaking Changes" section first.`,
    `- Keep it scannable; avoid deep nesting or code blocks unless essential.`,
    `- Write the notes in ${opts.language}.`,
  ].join("\n");
}

export function releaseUserPrompt(
  commits: CommitEntry[],
  opts: { from: string; to: string; project: string; version?: string },
): string {
  const header = opts.version
    ? `# ${opts.project} — ${opts.version}`
    : `# ${opts.project} (unreleased)`;
  const lines = commits.map((c) => `- ${c.hash.slice(0, 7)} ${c.message}`);
  return [
    `Range: ${opts.from}..${opts.to}`,
    ``,
    header,
    ``,
    `Commits in range:`,
    ``,
    ...lines,
  ].join("\n");
}
