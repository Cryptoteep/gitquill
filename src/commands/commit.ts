import { complete } from "../lib/ai.js";
import { clampSubject, parseConventional } from "../lib/conventional.js";
import {
  assertRepo,
  commit as gitCommit,
  getStagedDiff,
  hasStagedChanges,
  stageAll,
} from "../lib/git.js";
import { confirm, editInEditorSync } from "../lib/interactive.js";
import { log } from "../lib/logger.js";
import { commitSystemPrompt, commitUserPrompt } from "../lib/prompts.js";
import type { GitquillConfig } from "../types.js";

/**
 * `gitquill commit` — generate a commit message from staged changes and,
 * optionally, create the commit.
 *
 * Flags:
 *   --all            Stage everything first (git add -A)
 *   --no-body        Force a subject-only message
 *   --language <tag> Override the configured language
 *   --no-conventional  Skip Conventional Commits formatting
 *   --type <t>       Hint the Conventional Commit type (feat, fix, ...)
 *   --scope <s>      Hint the scope to use in the subject
 *   --max-diff <n>   Override the staged-diff size cap (characters)
 *   --yes            Commit immediately without confirmation
 *   --edit           Open $EDITOR before committing
 *   --dry-run        Print the message, do not commit
 *   --max-length <n> Override max subject length
 */
export interface CommitOptions {
  all?: boolean;
  body?: boolean;
  language?: string;
  conventional?: boolean;
  typeHint?: string;
  scopeHint?: string;
  maxDiff?: number;
  yes?: boolean;
  edit?: boolean;
  dryRun?: boolean;
  maxLength?: number;
}

export async function runCommit(
  config: GitquillConfig,
  opts: CommitOptions,
): Promise<void> {
  await assertRepo();

  if (opts.all) {
    await stageAll();
    log.info("Staged all changes.");
  }

  if (!(await hasStagedChanges())) {
    log.warn("Nothing staged. Use --all or `git add` first.");
    return;
  }

  const conventional = opts.conventional ?? config.commit.conventional;
  const emitBody = opts.body ?? config.commit.emitBody;
  const language = opts.language ?? config.commit.language;
  const maxLength = opts.maxLength ?? config.commit.maxLength;
  const maxDiff = opts.maxDiff ?? config.commit.maxDiff;

  const diff = await getStagedDiff();
  if (diff.length === 0) {
    log.warn("Staged diff is empty.");
    return;
  }

  // Guardrail: extremely large diffs blow up context windows of local models.
  const trimmed =
    diff.length > maxDiff
      ? diff.slice(0, maxDiff) + "\n\n[diff truncated by gitquill]"
      : diff;

  log.info(`Generating commit message with ${config.provider.model}…`);
  const result = await complete(
    config.provider,
    commitSystemPrompt({
      conventional,
      language,
      typeHint: opts.typeHint,
      scopeHint: opts.scopeHint,
    }),
    commitUserPrompt(trimmed, { maxLength, emitBody }),
  );

  const message = sanitize(result.text, { maxLength, conventional });

  if (opts.dryRun) {
    log.raw("──── proposed commit message ────");
    log.raw(message);
    log.raw("─────────────────────────────────");
    if (result.usage) {
      log.dim(
        `tokens: ${result.usage.total ?? "?"} · ${result.durationMs}ms · ${result.model}`,
      );
    }
    return;
  }

  log.raw("──── proposed commit message ────");
  log.raw(message);
  log.raw("─────────────────────────────────");
  if (result.usage) {
    log.dim(
      `tokens: ${result.usage.total ?? "?"} · ${result.durationMs}ms · ${result.model}`,
    );
  }

  if (opts.yes) {
    const hash = await gitCommit(message);
    log.success(`Committed: ${hash}`);
    return;
  }

  if (opts.edit) {
    const edited = editInEditorSync(message);
    if (!edited) {
      log.warn("Empty message — commit aborted.");
      return;
    }
    const hash = await gitCommit(edited);
    log.success(`Committed: ${hash}`);
    return;
  }

  const choice = await confirm("Commit with this message? (y)es / (n)o / (e)dit", "yes");
  if (choice === "no") {
    log.warn("Commit aborted.");
    return;
  }
  let finalMessage = message;
  if (choice === "edit") {
    finalMessage = editInEditorSync(message);
    if (!finalMessage) {
      log.warn("Empty message — commit aborted.");
      return;
    }
  }
  const hash = await gitCommit(finalMessage);
  log.success(`Committed: ${hash}`);
}

/** Tidy up the model output so it is commit-ready. */
function sanitize(
  text: string,
  opts: { maxLength: number; conventional: boolean },
): string {
  const lines = text.split("\n");
  const subject = clampSubject(lines[0].trim(), opts.maxLength);
  const body = lines
    .slice(1)
    .map((l) => l.trimEnd())
    .join("\n")
    .trim();

  if (opts.conventional) {
    const parsed = parseConventional(subject);
    if (!parsed) {
      log.warn(
        "Generated subject is not a valid Conventional Commit. Consider editing.",
      );
    }
  }

  return body ? `${subject}\n\n${body}` : subject;
}
