import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";
import { DEFAULT_CONFIG, type GitquillConfig } from "../types.js";
import { log } from "./logger.js";

/**
 * Config lives at ~/.gitquill/config.json so it is shared across every repo
 * on the machine. Repo-local overrides can be added later via .gitquill.json.
 */

const ProviderSchema = z.object({
  name: z.string().min(1),
  baseUrl: z.string().url(),
  apiKey: z.string().optional(),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().optional(),
  timeoutMs: z.number().int().positive().optional(),
});

const ConfigSchema = z.object({
  version: z.number().int().positive(),
  provider: ProviderSchema,
  commit: z.object({
    conventional: z.boolean(),
    maxLength: z.number().int().positive(),
    emitBody: z.boolean(),
    language: z.string().min(2),
  }),
  release: z.object({
    groupByType: z.boolean(),
    includeContributors: z.boolean(),
    language: z.string().min(2),
  }),
});

const CONFIG_DIR =
  process.env.GITQUILL_CONFIG_DIR ?? join(homedir(), ".gitquill");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");

export function configPath(): string {
  return CONFIG_PATH;
}

/** Load config, falling back to defaults and creating a file on first run. */
export function loadConfig(): GitquillConfig {
  if (!existsSync(CONFIG_PATH)) {
    saveConfig(DEFAULT_CONFIG);
    log.debug(`No config found — wrote defaults to ${CONFIG_PATH}`);
    return DEFAULT_CONFIG;
  }
  const raw = readFileSync(CONFIG_PATH, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    log.warn(`Config at ${CONFIG_PATH} is invalid JSON — using defaults.`);
    return DEFAULT_CONFIG;
  }
  const result = ConfigSchema.safeParse(parsed);
  if (!result.success) {
    log.warn(
      `Config validation failed (${result.error.issues[0]?.message}). Using defaults.`,
    );
    return DEFAULT_CONFIG;
  }
  // Merge with defaults so newly added fields are backfilled.
  return {
    ...DEFAULT_CONFIG,
    ...result.data,
    provider: { ...DEFAULT_CONFIG.provider, ...result.data.provider },
    commit: { ...DEFAULT_CONFIG.commit, ...result.data.commit },
    release: { ...DEFAULT_CONFIG.release, ...result.data.release },
  } as GitquillConfig;
}

/** Persist config to disk, creating the directory if needed. */
export function saveConfig(config: GitquillConfig): void {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf8");
}

/** Deep-merge a partial patch into the persisted config. */
export function updateConfig(patch: {
  provider?: Partial<GitquillConfig["provider"]>;
  commit?: Partial<GitquillConfig["commit"]>;
  release?: Partial<GitquillConfig["release"]>;
}): GitquillConfig {
  const current = loadConfig();
  const next: GitquillConfig = {
    ...current,
    provider: { ...current.provider, ...(patch.provider ?? {}) },
    commit: { ...current.commit, ...(patch.commit ?? {}) },
    release: { ...current.release, ...(patch.release ?? {}) },
  };
  saveConfig(next);
  return next;
}
