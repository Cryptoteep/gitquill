import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import { DEFAULT_CONFIG, type GitquillConfig } from "../types.js";
import { log } from "./logger.js";

/**
 * Config layering:
 *
 *   1. Built-in defaults (src/types.ts DEFAULT_CONFIG)
 *   2. Global user config  (~/.gitquill/config.json)
 *   3. Repo-local override (./.gitquill.json, optional, partial)
 *
 * Later layers win. Repo-local overrides are intentionally partial — teams
 * can commit e.g. a project language or a preferred model without touching
 * anyone's global config.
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
    maxDiff: z.number().int().positive(),
  }),
  release: z.object({
    groupByType: z.boolean(),
    includeContributors: z.boolean(),
    language: z.string().min(2),
    header: z.boolean(),
  }),
});

// A *partial* schema used for repo-local .gitquill.json — every field optional.
const RepoOverrideSchema = z
  .object({
    provider: ProviderSchema.partial(),
    commit: z
      .object({
        conventional: z.boolean().optional(),
        maxLength: z.number().int().positive().optional(),
        emitBody: z.boolean().optional(),
        language: z.string().min(2).optional(),
        maxDiff: z.number().int().positive().optional(),
      })
      .partial(),
    release: z
      .object({
        groupByType: z.boolean().optional(),
        includeContributors: z.boolean().optional(),
        language: z.string().min(2).optional(),
        header: z.boolean().optional(),
      })
      .partial(),
  })
  .partial();

const CONFIG_DIR =
  process.env.GITQUILL_CONFIG_DIR ?? join(homedir(), ".gitquill");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const REPO_OVERRIDE_PATH = resolve(process.cwd(), ".gitquill.json");

export function configPath(): string {
  return CONFIG_PATH;
}

export function repoOverridePath(): string {
  return REPO_OVERRIDE_PATH;
}

/** Load config, falling back to defaults and creating a file on first run. */
export function loadConfig(): GitquillConfig {
  let base = loadGlobalConfig();
  base = applyRepoOverride(base);
  return base;
}

function loadGlobalConfig(): GitquillConfig {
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
  return mergeWithDefaults(result.data);
}

/** Merge a validated (full) config over the defaults to backfill new fields. */
function mergeWithDefaults(data: z.infer<typeof ConfigSchema>): GitquillConfig {
  return {
    ...DEFAULT_CONFIG,
    ...data,
    provider: { ...DEFAULT_CONFIG.provider, ...data.provider },
    commit: { ...DEFAULT_CONFIG.commit, ...data.commit },
    release: { ...DEFAULT_CONFIG.release, ...data.release },
  } as GitquillConfig;
}

/** Layer an optional repo-local `.gitquill.json` on top of the global config. */
function applyRepoOverride(base: GitquillConfig): GitquillConfig {
  if (!existsSync(REPO_OVERRIDE_PATH)) return base;
  const raw = readFileSync(REPO_OVERRIDE_PATH, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    log.warn(`Repo override at ${REPO_OVERRIDE_PATH} is invalid JSON — ignored.`);
    return base;
  }
  const result = RepoOverrideSchema.safeParse(parsed);
  if (!result.success) {
    log.warn(
      `Repo override validation failed (${result.error.issues[0]?.message}) — ignored.`,
    );
    return base;
  }
  const o = result.data;
  log.debug(`Applying repo-local override from ${REPO_OVERRIDE_PATH}`);
  return {
    ...base,
    provider: { ...base.provider, ...(o.provider ?? {}) },
    commit: { ...base.commit, ...(o.commit ?? {}) },
    release: { ...base.release, ...(o.release ?? {}) },
  } as GitquillConfig;
}

/** Persist config to disk, creating the directory if needed. */
export function saveConfig(config: GitquillConfig): void {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf8");
}

/** Deep-merge a partial patch into the persisted *global* config. */
export function updateConfig(patch: {
  provider?: Partial<GitquillConfig["provider"]>;
  commit?: Partial<GitquillConfig["commit"]>;
  release?: Partial<GitquillConfig["release"]>;
}): GitquillConfig {
  const current = loadGlobalConfig();
  const next: GitquillConfig = {
    ...current,
    provider: { ...current.provider, ...(patch.provider ?? {}) },
    commit: { ...current.commit, ...(patch.commit ?? {}) },
    release: { ...current.release, ...(patch.release ?? {}) },
  };
  saveConfig(next);
  return next;
}
