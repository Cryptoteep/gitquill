import simpleGit, { type SimpleGit } from "simple-git";
import { log } from "./logger.js";
import type { CommitEntry } from "../types.js";

/**
 * Thin wrapper around simple-git so the rest of the codebase never imports
 * the library directly. This makes it trivial to mock or swap later.
 */

let cached: SimpleGit | null = null;

function git(): SimpleGit {
  if (!cached) cached = simpleGit();
  return cached;
}

/** Ensure we are inside a git repository; throws a friendly error otherwise. */
export async function assertRepo(): Promise<void> {
  const isRepo = await git().checkIsRepo();
  if (!isRepo) {
    throw new Error(
      "Not a git repository. Run `git init` or move into a repo first.",
    );
  }
}

/** Return the staged diff (what `git commit` would commit). */
export async function getStagedDiff(): Promise<string> {
  const diff = await git().diff(["--cached"]);
  return diff;
}

/** Return combined staged + unstaged diff (useful for `--all`). */
export async function getFullDiff(): Promise<string> {
  return git().diff();
}

/** True when there is nothing staged. */
export async function hasStagedChanges(): Promise<boolean> {
  const diff = await getStagedDiff();
  return diff.trim().length > 0;
}

/** Stage all changes (equivalent to `git add -A`). */
export async function stageAll(): Promise<void> {
  await git().add(".");
}

/** Create a commit with the given message. */
export async function commit(message: string): Promise<string> {
  const result = await git().commit(message);
  return result.commit;
}

/** List commits between two refs (range excluded on the left). */
export async function listCommits(
  from: string,
  to: string,
): Promise<CommitEntry[]> {
  const logResult = await git().log({
    from,
    to,
    format: {
      hash: "%H",
      author: "%an",
      date: "%aI",
      message: "%s",
      body: "%b",
    },
  });
  return logResult.all.map((c) => ({
    hash: c.hash,
    author: c.author,
    date: c.date,
    message: c.message,
    body: (c.body || "").trim() || undefined,
  }));
}

/** Resolve a symbolic ref to a concrete hash. */
export async function resolveRef(ref: string): Promise<string> {
  try {
    const result = await git().revparse([ref]);
    return result.trim();
  } catch {
    throw new Error(`Could not resolve git ref: ${ref}`);
  }
}

/** Current HEAD short hash. */
export async function currentHash(): Promise<string> {
  const h = await git().revparse(["--short", "HEAD"]);
  return h.trim();
}

/** Latest tag reachable from HEAD, or null. */
export async function latestTag(): Promise<string | null> {
  try {
    const tag = await git().raw(["describe", "--tags", "--abbrev=0"]);
    return tag.trim();
  } catch {
    log.debug("No tags found in repository.");
    return null;
  }
}

/** Read the project name from the git remote, falling back to the dir name. */
export async function projectName(): Promise<string> {
  try {
    const remotes = await git().getRemotes(true);
    const origin = remotes.find((r) => r.name === "origin");
    const url = origin?.refs.fetch || origin?.refs.push;
    if (url) {
      const match = url.match(/[:/]([^/]+?)(?:\.git)?$/);
      if (match) return match[1];
    }
  } catch {
    /* ignore */
  }
  return process.cwd().split("/").pop() || "project";
}
