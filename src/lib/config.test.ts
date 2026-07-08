import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";

/**
 * config.ts captures `process.env.GITQUILL_CONFIG_DIR` into a module-level
 * `CONFIG_DIR` constant at import time. To point it at a temp dir we must set
 * the env var BEFORE the module is evaluated. `vi.hoisted` runs this callback
 * before the test file's imports (including `./config.js`) are resolved, so
 * the env var is in place when config.ts loads.
 *
 * We deliberately avoid any imported helpers inside the hoisted callback
 * (imports haven't run yet) and stick to globals: process, Math, Date.
 */
const TMP_DIR: string = vi.hoisted(() => {
  const base = process.env.TMPDIR || process.env.TMP || "/tmp";
  const dir = `${base}/gitquill-test-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
  process.env.GITQUILL_CONFIG_DIR = dir;
  return dir;
});

import { DEFAULT_CONFIG } from "../types.js";
import {
  configPath,
  loadConfig,
  repoOverridePath,
  saveConfig,
  updateConfig,
} from "./config.js";

const REPO_OVERRIDE = repoOverridePath();
const CONFIG_FILE = configPath();
let backedUpOverride: string | null = null;

beforeAll(() => {
  mkdirSync(TMP_DIR, { recursive: true });
  // Guard: config.ts must have picked up our temp dir. If it didn't, bail
  // loudly BEFORE any test touches loadConfig() — otherwise we'd risk
  // clobbering the user's real ~/.gitquill/config.json.
  // Normalize separators so the check also works on Windows, where
  // configPath() returns backslash paths but TMP_DIR was built with "/".
  if (
    !CONFIG_FILE.replaceAll("\\", "/").startsWith(
      TMP_DIR.replaceAll("\\", "/"),
    )
  ) {
    throw new Error(
      `configPath() (${CONFIG_FILE}) is not inside TMP_DIR (${TMP_DIR}); ` +
        `GITQUILL_CONFIG_DIR was not picked up at module load — refusing to run.`,
    );
  }
  // Back up any pre-existing repo-local override in cwd so we can restore it.
  if (existsSync(REPO_OVERRIDE)) {
    backedUpOverride = readFileSync(REPO_OVERRIDE, "utf8");
    unlinkSync(REPO_OVERRIDE);
  }
});

beforeEach(() => {
  // Start each test with a clean global config file.
  if (existsSync(CONFIG_FILE)) unlinkSync(CONFIG_FILE);
  if (existsSync(REPO_OVERRIDE)) unlinkSync(REPO_OVERRIDE);
});

afterEach(() => {
  if (existsSync(REPO_OVERRIDE)) unlinkSync(REPO_OVERRIDE);
});

afterAll(() => {
  rmSync(TMP_DIR, { recursive: true, force: true });
  // Restore a backed-up repo override if there was one.
  if (backedUpOverride !== null) {
    writeFileSync(REPO_OVERRIDE, backedUpOverride, "utf8");
  } else if (existsSync(REPO_OVERRIDE)) {
    unlinkSync(REPO_OVERRIDE);
  }
});

describe("loadConfig defaults", () => {
  it("writes defaults on a fresh dir and returns them", () => {
    expect(existsSync(CONFIG_FILE)).toBe(false);
    const cfg = loadConfig();
    // side effect: the file is now created
    expect(existsSync(CONFIG_FILE)).toBe(true);

    expect(cfg.provider.name).toBe("ollama");
    expect(cfg.commit.conventional).toBe(true);
    expect(cfg.commit.maxDiff).toBe(20_000);
    expect(cfg.release.header).toBe(true);
    expect(cfg.version).toBe(1);
  });
});

describe("saveConfig / loadConfig round-trip", () => {
  it("persists and reloads a modified config", () => {
    const modified = {
      ...DEFAULT_CONFIG,
      commit: { ...DEFAULT_CONFIG.commit, language: "fr", maxLength: 60 },
      provider: { ...DEFAULT_CONFIG.provider, model: "llama3.1:8b" },
    };
    saveConfig(modified);
    const loaded = loadConfig();
    expect(loaded.commit.language).toBe("fr");
    expect(loaded.commit.maxLength).toBe(60);
    expect(loaded.provider.model).toBe("llama3.1:8b");
    // untouched defaults still present
    expect(loaded.release.header).toBe(true);
  });
});

describe("updateConfig", () => {
  it("merges a partial patch into the persisted global config", () => {
    // Establish a baseline persisted config first.
    saveConfig(DEFAULT_CONFIG);
    expect(loadConfig().commit.language).toBe("en");

    const next = updateConfig({ commit: { language: "es" } });
    expect(next.commit.language).toBe("es");
    // other commit fields preserved
    expect(next.commit.conventional).toBe(true);
    expect(next.commit.maxDiff).toBe(20_000);

    // Re-load from disk to confirm persistence.
    expect(loadConfig().commit.language).toBe("es");
  });
});

describe("repo-local override", () => {
  it("a .gitquill.json in cwd overrides the global config", () => {
    // Baseline global config with a known language.
    saveConfig({
      ...DEFAULT_CONFIG,
      commit: { ...DEFAULT_CONFIG.commit, language: "es" },
    });
    expect(loadConfig().commit.language).toBe("es");

    // Drop a repo-local override in process.cwd().
    writeFileSync(
      REPO_OVERRIDE,
      JSON.stringify({ commit: { language: "ja" } }),
      "utf8",
    );

    const loaded = loadConfig();
    expect(loaded.commit.language).toBe("ja"); // override wins
    // untouched global values still flow through
    expect(loaded.commit.conventional).toBe(true);
    expect(loaded.provider.name).toBe("ollama");
  });
});

describe("invalid config fallback", () => {
  it("falls back to defaults when the global config is invalid JSON", () => {
    writeFileSync(CONFIG_FILE, "{ this is :: not valid json ///", "utf8");
    const cfg = loadConfig(); // must not throw
    expect(cfg).toEqual(DEFAULT_CONFIG);
    expect(cfg.provider.name).toBe("ollama");
    expect(cfg.commit.conventional).toBe(true);
  });

  it("ignores an invalid repo-local override without throwing", () => {
    saveConfig({
      ...DEFAULT_CONFIG,
      commit: { ...DEFAULT_CONFIG.commit, language: "en" },
    });
    writeFileSync(REPO_OVERRIDE, "<<<not json>>>", "utf8");
    const cfg = loadConfig();
    expect(cfg.commit.language).toBe("en"); // global value kept
  });
});
