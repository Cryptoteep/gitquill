/**
 * gitquill — type definitions
 *
 * Everything the CLI passes around internally is typed here so that the
 * commands and the library layer share a single source of truth.
 */

/** Conventional Commit types as defined by the spec. */
export type ConventionalType =
  | "feat"
  | "fix"
  | "docs"
  | "style"
  | "refactor"
  | "perf"
  | "test"
  | "build"
  | "ci"
  | "chore"
  | "revert";

/** A parsed Conventional Commit header. */
export interface ParsedConventionalCommit {
  type: ConventionalType;
  scope?: string;
  breaking: boolean;
  description: string;
}

/** A single commit returned by the git layer. */
export interface CommitEntry {
  hash: string;
  author: string;
  date: string;
  message: string;
  body?: string;
}

/** Output of an AI generation request. */
export interface GenerationResult {
  text: string;
  model: string;
  /** Tokens reported by the provider, if any. */
  usage?: {
    prompt?: number;
    completion?: number;
    total?: number;
  };
  /** Wall-clock time of the request in ms. */
  durationMs: number;
}

/** Provider configuration. Any OpenAI-compatible endpoint works. */
export interface ProviderConfig {
  /** e.g. "openai", "ollama", "lmstudio", "groq", "openrouter" */
  name: string;
  /** Base URL of the OpenAI-compatible API. */
  baseUrl: string;
  /** API key (optional for local providers). */
  apiKey?: string;
  /** Model identifier to send to the provider. */
  model: string;
  /** Sampling temperature, 0..2. */
  temperature?: number;
  /** Max tokens for the completion. */
  maxTokens?: number;
  /** Optional request timeout in ms. */
  timeoutMs?: number;
}

/** Full user configuration persisted to disk. */
export interface GitquillConfig {
  /** Schema version for forward migrations. */
  version: number;
  provider: ProviderConfig;
  /** Commit-message generation options. */
  commit: {
    /** Enforce Conventional Commits format. */
    conventional: boolean;
    /** Maximum subject-line length. */
    maxLength: number;
    /** Include a generated body when the change is non-trivial. */
    emitBody: boolean;
    /** Language for the generated message (BCP-47, e.g. "en", "ru", "es"). */
    language: string;
    /** Cap the staged-diff size sent to the model (characters). */
    maxDiff: number;
  };
  /** Release-notes generation options. */
  release: {
    /** Group entries by Conventional Commit type. */
    groupByType: boolean;
    /** Include contributor names. */
    includeContributors: boolean;
    /** Language for the generated notes. */
    language: string;
    /** Prepend an `# project — version` header to the output. */
    header: boolean;
  };
}

/** Default configuration used on first run. */
export const DEFAULT_CONFIG: GitquillConfig = {
  version: 1,
  provider: {
    name: "ollama",
    baseUrl: "http://localhost:11434/v1",
    apiKey: "ollama",
    model: "qwen2.5-coder:7b",
    temperature: 0.3,
    maxTokens: 512,
    timeoutMs: 60_000,
  },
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
};
