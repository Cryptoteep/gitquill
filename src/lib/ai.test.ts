import { describe, expect, it } from "vitest";
import type { ProviderConfig } from "../types.js";
import { complete, ping } from "./ai.js";

/**
 * An unreachable provider config. Port 1 is privileged & unused, so a TCP
 * connection attempt fails fast with ECONNREFUSED. We keep a short timeoutMs
 * as a safety net in case the connection hangs instead of refusing.
 */
const unreachable: ProviderConfig = {
  name: "unreachable",
  baseUrl: "http://127.0.0.1:1/v1",
  apiKey: "unused",
  model: "test-model",
  timeoutMs: 500,
};

describe("complete", () => {
  it("throws a helpful 'Provider request failed' error on an unreachable endpoint", async () => {
    await expect(complete(unreachable, "system", "user")).rejects.toThrow(
      /Provider request failed/,
    );
  }, 15000);

  it("preserves the underlying cause on the wrapped error", async () => {
    try {
      await complete(unreachable, "system", "user");
      throw new Error("expected complete() to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toMatch(/Provider request failed/);
      // the original provider error is attached as `cause`
      expect((err as Error & { cause?: unknown }).cause).toBeDefined();
    }
  }, 15000);
});

describe("ping", () => {
  it("returns { ok: false } with a detail string on an unreachable endpoint", async () => {
    const res = await ping(unreachable);
    expect(res.ok).toBe(false);
    expect(typeof res.detail).toBe("string");
    expect(res.detail.length).toBeGreaterThan(0);
  }, 15000);
});

describe("ProviderConfig smoke", () => {
  it("accepts a valid-shaped config object (type-level smoke)", () => {
    const cfg: ProviderConfig = {
      name: "ollama",
      baseUrl: "http://localhost:11434/v1",
      apiKey: "ollama",
      model: "qwen2.5-coder:7b",
      temperature: 0.3,
      maxTokens: 512,
      timeoutMs: 60_000,
    };
    expect(cfg.baseUrl).toBe("http://localhost:11434/v1");
    expect(cfg.model).toBe("qwen2.5-coder:7b");
    expect(cfg.timeoutMs).toBe(60_000);
  });
});
