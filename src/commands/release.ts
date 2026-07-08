import { complete } from "../lib/ai.js";
import {
  assertRepo,
  latestTag,
  listCommits,
  projectName,
  resolveRef,
} from "../lib/git.js";
import { log } from "../lib/logger.js";
import { releaseSystemPrompt, releaseUserPrompt } from "../lib/prompts.js";
import type { GitquillConfig } from "../types.js";

/**
 * `gitquill release` — generate Markdown release notes from a commit range.
 *
 * Flags:
 *   --from <ref>   Start of range (default: latest tag or HEAD~20)
 *   --to <ref>     End of range (default: HEAD)
 *   --version <v>  Label the notes with a version (e.g. v1.2.0)
 *   --language <tag> Override the configured language
 *   --flat         Do not group by Conventional Commit type
 *   --no-contributors  Omit contributor names
 *   --out <file>   Write the notes to a file (default: stdout)
 *   --dry-run      Print the range & commit count, skip generation
 */
export interface ReleaseOptions {
  from?: string;
  to?: string;
  version?: string;
  language?: string;
  flat?: boolean;
  noContributors?: boolean;
  out?: string;
  dryRun?: boolean;
}

import { writeFileSync } from "node:fs";

export async function runRelease(
  config: GitquillConfig,
  opts: ReleaseOptions,
): Promise<void> {
  await assertRepo();

  const to = opts.to ?? "HEAD";
  const from = opts.from ?? (await latestTag()) ?? "HEAD~20";

  let fromHash: string;
  try {
    fromHash = await resolveRef(from);
  } catch {
    log.warn(`Could not resolve --from "${from}". Falling back to HEAD~20.`);
    fromHash = await resolveRef("HEAD~20");
  }
  const toHash = await resolveRef(to);

  const commits = await listCommits(fromHash, toHash);
  if (commits.length === 0) {
    log.warn(`No commits found in range ${from}..${to}.`);
    return;
  }

  log.info(`Range ${fromHash.slice(0, 7)}..${toHash.slice(0, 7)} — ${commits.length} commit(s).`);

  if (opts.dryRun) {
    for (const c of commits) {
      log.raw(`${c.hash.slice(0, 7)}  ${c.message}`);
    }
    return;
  }

  const project = await projectName();
  const groupByType = opts.flat ? false : config.release.groupByType;
  const includeContributors = opts.noContributors ? false : config.release.includeContributors;
  const language = opts.language ?? config.release.language;

  log.info(`Generating release notes with ${config.provider.model}…`);
  const result = await complete(
    config.provider,
    releaseSystemPrompt({ groupByType, includeContributors, language }),
    releaseUserPrompt(commits, {
      from: fromHash.slice(0, 7),
      to: toHash.slice(0, 7),
      project,
      version: opts.version,
    }),
  );

  const notes = result.text;

  if (opts.out) {
    writeFileSync(opts.out, notes + "\n", "utf8");
    log.success(`Release notes written to ${opts.out}`);
  } else {
    log.raw(notes);
  }

  if (result.usage) {
    log.dim(
      `tokens: ${result.usage.total ?? "?"} · ${result.durationMs}ms · ${result.model}`,
    );
  }
}
