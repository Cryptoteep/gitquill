import { ping } from "../lib/ai.js";
import { loadConfig } from "../lib/config.js";
import { assertRepo, currentHash, latestTag } from "../lib/git.js";
import { log } from "../lib/logger.js";
import { execFileSync } from "node:child_process";

/**
 * `gitquill doctor` — diagnose the local setup so users can self-serve
 * the most common "it doesn't work" issues.
 */
export async function runDoctor(): Promise<void> {
  const config = loadConfig();
  let problems = 0;

  // 1. Node version
  const nodeVersion = process.versions.node;
  const major = Number(nodeVersion.split(".")[0]);
  if (major >= 18) {
    log.success(`Node.js v${nodeVersion}`);
  } else {
    log.error(`Node.js v${nodeVersion} — gitquill requires Node >= 18.`);
    problems++;
  }

  // 2. git binary
  try {
    const gitVer = execFileSync("git", ["--version"], { encoding: "utf8" }).trim();
    log.success(gitVer);
  } catch {
    log.error("git binary not found on PATH.");
    problems++;
  }

  // 3. Inside a repo?
  try {
    await assertRepo();
    const hash = await currentHash();
    const tag = await latestTag();
    log.success(`Repository at HEAD ${hash}${tag ? ` (latest tag: ${tag})` : ""}`);
  } catch (err) {
    log.warn(err instanceof Error ? err.message : "Not in a git repository.");
  }

  // 4. Provider config sanity
  const p = config.provider;
  log.info(`Provider: ${p.name} | model: ${p.model} | baseUrl: ${p.baseUrl}`);
  if (!p.apiKey && !/localhost|127\.0\.0\.1/.test(p.baseUrl)) {
    log.warn("Remote provider has no API key set.");
    problems++;
  }

  // 5. Connectivity
  log.info("Testing provider connectivity…");
  const probe = await ping(p);
  if (probe.ok) {
    log.success(`Provider reachable (${probe.detail}).`);
  } else {
    log.error(`Provider unreachable: ${probe.detail}`);
    problems++;
    log.dim(
      `Tip: for local models run \`ollama serve\` and \`ollama pull ${p.model}\`.`,
    );
  }

  if (problems === 0) {
    log.success("All checks passed — gitquill is ready.");
  } else {
    log.warn(`${problems} problem(s) found. See hints above.`);
  }
}
