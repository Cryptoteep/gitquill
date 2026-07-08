import readline from "node:readline";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { log } from "./logger.js";

/**
 * Minimal interactive helpers. We intentionally avoid a heavy TUI library so
 * the binary stays small and dependency-light.
 *
 *   1. confirm(question) → yes / no / edit
 *   2. editInEditorSync(initial) → opens $EDITOR, returns saved content
 *   3. ask(question, def) → free-text prompt
 */

export type ConfirmChoice = "yes" | "edit" | "no";

export function confirm(
  question: string,
  defaultValue: ConfirmChoice = "yes",
): Promise<ConfirmChoice> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY,
  });
  const hint =
    defaultValue === "yes" ? "Y/n/e" : defaultValue === "no" ? "y/N/e" : "y/n/e";
  return new Promise((resolve) => {
    rl.question(`${question} [${hint}] `, (answer) => {
      rl.close();
      const a = answer.trim().toLowerCase();
      if (a === "y" || a === "yes") return resolve("yes");
      if (a === "n" || a === "no") return resolve("no");
      if (a === "e" || a === "edit") return resolve("edit");
      return resolve(defaultValue);
    });
  });
}

/** Resolve the user's preferred editor. */
function resolveEditor(): string {
  return (
    process.env.EDITOR ||
    process.env.VISUAL ||
    (process.platform === "win32" ? "notepad" : "nano")
  );
}

/** Read back a temp file, stripping comment lines. */
function readBack(file: string): string {
  if (!existsSync(file)) return "";
  const content = readFileSync(file, "utf8");
  return content
    .split("\n")
    .filter((l) => !l.startsWith("#"))
    .join("\n")
    .trimEnd();
}

/** Open $EDITOR with `initial`; block until the editor exits; return content. */
export function editInEditorSync(initial: string): string {
  const editor = resolveEditor();
  const dir = mkdtempSync(join(tmpdir(), "gitquill-"));
  const file = join(dir, "COMMIT_EDITMSG");
  const hint =
    "\n\n# --- gitquill ---\n# Lines starting with '#' are ignored.\n# Save & quit to confirm; clear the file to abort.\n";
  writeFileSync(file, initial + hint, "utf8");

  try {
    execFileSync(editor, [file], { stdio: "inherit" });
  } catch (err) {
    log.warn(
      `Editor "${editor}" failed: ${err instanceof Error ? err.message : err}`,
    );
    return initial;
  }
  return readBack(file);
}

/** Free-text question (used by `config set` interactively). */
export function ask(question: string, def?: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY,
  });
  return new Promise((resolve) => {
    rl.question(`${question}${def ? ` [${def}]` : ""} `, (answer) => {
      rl.close();
      resolve(answer.trim() || def || "");
    });
  });
}
