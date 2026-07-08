import { existsSync, writeFileSync } from "node:fs";
import {
  configPath,
  loadConfig,
  repoOverridePath,
  saveConfig,
  updateConfig,
} from "../lib/config.js";
import { log } from "../lib/logger.js";
import type { GitquillConfig } from "../types.js";

/**
 * `gitquill config` — inspect & edit the persisted configuration.
 *
 * Subcommands:
 *   show                      Print the current config + path
 *   set <key> <value>         Set a dotted key (e.g. provider.model)
 *   provider <name>           Apply a preset for openai / ollama / groq / openrouter
 *   reset                     Restore defaults
 *   path                      Print the config file path
 */

type PresetName = "openai" | "ollama" | "groq" | "openrouter" | "lmstudio";

const PRESETS: Record<PresetName, Partial<GitquillConfig["provider"]>> = {
  openai: {
    name: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    apiKey: process.env.OPENAI_API_KEY,
  },
  ollama: {
    name: "ollama",
    baseUrl: "http://localhost:11434/v1",
    apiKey: "ollama",
    model: "qwen2.5-coder:7b",
  },
  groq: {
    name: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    apiKey: process.env.GROQ_API_KEY,
  },
  openrouter: {
    name: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    apiKey: process.env.OPENROUTER_API_KEY,
  },
  lmstudio: {
    name: "lmstudio",
    baseUrl: "http://localhost:1234/v1",
    apiKey: "lm-studio",
    model: "local-model",
  },
};

export function showConfig(): void {
  const config = loadConfig();
  log.raw(`# path: ${configPath()}`);
  log.raw(`# exists: ${existsSync(configPath())}`);
  log.raw(JSON.stringify(config, null, 2));
}

export function printPath(): void {
  log.raw(configPath());
}

export function setKey(key: string, value: string): void {
  const keys = key.split(".");
  if (keys.length < 2) {
    log.error(`Key must look like "provider.model" or "commit.language".`);
    return;
  }
  const [section, field, ...rest] = keys;
  const fullKey = rest.length ? `${field}.${rest.join(".")}` : field;

  const coerced = coerce(value);

  if (section === "provider") {
    updateConfig({ provider: { [fullKey]: coerced } });
  } else if (section === "commit") {
    updateConfig({ commit: { [fullKey]: coerced } });
  } else if (section === "release") {
    updateConfig({ release: { [fullKey]: coerced } });
  } else {
    log.error(`Unknown section "${section}". Use provider | commit | release.`);
    return;
  }
  log.success(`Set ${key} = ${JSON.stringify(coerced)}`);
}

export function applyPreset(name: string): void {
  const preset = PRESETS[name as PresetName];
  if (!preset) {
    log.error(
      `Unknown preset "${name}". Available: ${Object.keys(PRESETS).join(", ")}`,
    );
    return;
  }
  if (preset.apiKey === undefined) {
    log.warn(
      `Preset "${name}" expects an API key in the environment (e.g. ${name.toUpperCase()}_API_KEY). Set it afterwards with \`gitquill config set provider.apiKey <key>\`.`,
    );
  }
  const next = updateConfig({ provider: preset });
  log.success(`Provider preset applied: ${name}`);
  log.dim(`model = ${next.provider.model}`);
  log.dim(`baseUrl = ${next.provider.baseUrl}`);
}

export function resetConfig(): void {
  saveConfig({
    version: 1,
    provider: PRESETS.ollama as GitquillConfig["provider"],
    commit: {
      conventional: true,
      maxLength: 72,
      emitBody: true,
      language: "en",
      maxDiff: 20_000,
    },
    release: {
      groupByType: true,
      includeContributors: true,
      language: "en",
      header: true,
    },
  });
  log.success(`Config reset to defaults at ${configPath()}`);
}

/** Coerce a CLI string into the right JS primitive. */
function coerce(value: string): string | number | boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

/** Write a starter repo-local `.gitquill.json` (does not overwrite). */
export function initRepoOverride(force = false): void {
  const path = repoOverridePath();
  if (existsSync(path) && !force) {
    log.warn(`${path} already exists. Use --force to overwrite.`);
    return;
  }
  const template = {
    "//": "Repo-local gitquill overrides. Committed to share with the team.",
    commit: {
      language: "en",
      maxLength: 72,
    },
    release: {
      language: "en",
      groupByType: true,
    },
  };
  writeFileSync(path, JSON.stringify(template, null, 2) + "\n", "utf8");
  log.success(`Wrote repo-local override to ${path}`);
  log.dim("Edit it, then commit to share with your team.");
}
