import OpenAI from "openai";
import type { GenerationResult, ProviderConfig } from "../types.js";
import { log } from "./logger.js";

/**
 * Provider layer.
 *
 * gitquill talks to any OpenAI-compatible Chat Completions endpoint. That
 * means a single client works against:
 *   - OpenAI (api.openai.com/v1)
 *   - Ollama  (localhost:11434/v1)         ← default, privacy-first
 *   - LM Studio, Jan, llama.cpp server
 *   - Groq, OpenRouter, Together, Mistral, DeepSeek, vLLM, etc.
 *
 * No vendor lock-in, works fully offline with a local model.
 */

let cached: OpenAI | null = null;
let cachedKey = "";

function client(cfg: ProviderConfig): OpenAI {
  const cacheKey = `${cfg.baseUrl}::${cfg.apiKey ?? ""}`;
  if (cached && cachedKey === cacheKey) return cached;
  cached = new OpenAI({
    baseURL: cfg.baseUrl,
    apiKey: cfg.apiKey ?? "unused",
    timeout: cfg.timeoutMs ?? 60_000,
    maxRetries: 1,
  });
  cachedKey = cacheKey;
  return cached;
}

/** Run a chat completion and return normalized output. */
export async function complete(
  cfg: ProviderConfig,
  system: string,
  user: string,
): Promise<GenerationResult> {
  const start = Date.now();
  const openai = client(cfg);
  log.debug(`→ ${cfg.name} ${cfg.model} @ ${cfg.baseUrl}`);

  try {
    const res = await openai.chat.completions.create({
      model: cfg.model,
      temperature: cfg.temperature ?? 0.3,
      max_tokens: cfg.maxTokens ?? 512,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      stream: false,
    });

    const text = (res.choices[0]?.message?.content ?? "").trim();
    if (!text) {
      throw new Error("Provider returned an empty response.");
    }

    const usage = res.usage
      ? {
          prompt: res.usage.prompt_tokens,
          completion: res.usage.completion_tokens,
          total: res.usage.total_tokens,
        }
      : undefined;

    return {
      text: stripCodeFences(text),
      model: res.model ?? cfg.model,
      usage,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Provider request failed (${cfg.name}, ${cfg.model}): ${msg}\n` +
        `Check your config with \`gitquill config show\` and the endpoint at ${cfg.baseUrl}.`,
      { cause: err },
    );
  }
}

/** Quick connectivity check used by `gitquill doctor`. */
export async function ping(cfg: ProviderConfig): Promise<{
  ok: boolean;
  detail: string;
}> {
  try {
    const openai = client(cfg);
    await openai.models.list();
    return { ok: true, detail: "models endpoint reachable" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, detail: msg };
  }
}

/** Remove accidental ``` fences some models add despite instructions. */
function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    const lines = trimmed.split("\n");
    // drop first fence line (and optional language tag)
    lines.shift();
    if (lines[lines.length - 1]?.trim() === "```") lines.pop();
    return lines.join("\n").trim();
  }
  return trimmed;
}
