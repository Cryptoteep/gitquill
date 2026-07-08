/**
 * Mock OpenAI-compatible server for testing gitquill without a real LLM.
 *
 * Run: `bun test/mock-server.ts 11434`
 *
 * Implements just enough of the OpenAI Chat Completions + Models API to let
 * gitquill's `lib/ai.ts` (which uses the `openai` SDK) talk to it.
 *
 * The "model" inspects the system prompt to decide whether to emit a commit
 * message or release notes, and returns deterministic, spec-shaped output so
 * tests are reproducible.
 */

const port = Number(process.argv[2] || 11434);

const _server = Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);

    // CORS / preflight (harmless for SDK)
    if (req.method === "OPTIONS") {
      return new Response(null, {
        headers: cors(),
      });
    }

    // GET /v1/models — used by `gitquill doctor` ping
    if (req.method === "GET" && url.pathname === "/v1/models") {
      return json({
        object: "list",
        data: [
          {
            id: "mock-qwen2.5-coder:7b",
            object: "model",
            created: 0,
            owned_by: "gitquill-test",
          },
        ],
      });
    }

    // POST /v1/chat/completions — the main path
    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const body = await req.json().catch(() => ({}));
      const messages: { role: string; content: string }[] = body.messages ?? [];
      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const user = messages.find((m) => m.role === "user")?.content ?? "";

      const content = craft(system, user);

      return json({
        id: "chatcmpl-mock-" + Math.random().toString(36).slice(2, 8),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: body.model ?? "mock-qwen2.5-coder:7b",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content },
            finish_reason: "stop",
          },
        ],
        usage: {
          prompt_tokens: Math.ceil(system.length / 4 + user.length / 4),
          completion_tokens: Math.ceil(content.length / 4),
          total_tokens: Math.ceil((system.length + user.length + content.length) / 4),
        },
      });
    }

    return json({ error: "not found", path: url.pathname }, 404);
  },
});

function craft(system: string, user: string): string {
  // Commit message flow
  if (/commit message/i.test(system)) {
    const conventional = /Conventional Commits/i.test(system);
    const wantsBody = /body for non-trivial|Include a body/i.test(system);

    // Honor explicit hints the CLI forwards in the system prompt.
    const typeHint = system.match(/type should be "([^"]+)"/)?.[1];
    const scopeHint = system.match(/scope should be "([^"]+)"/)?.[1];

    // Heuristic: detect added files from the diff to craft a plausible message.
    const added = [...user.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1]);
    const feature = /function|feat|add/i.test(user);

    const type = typeHint ?? (feature ? "feat" : "fix");
    const file = added[0] ?? "core";
    const scope = scopeHint ?? file.replace(/\.(ts|js|py|go|rs)$/, "").replace(/[/\\]/g, "-");

    const subject = conventional
      ? `${type}(${scope}): update ${file} with new behavior`
      : `Update ${file} with new behavior`;

    if (!wantsBody) return subject;
    return `${subject}

- introduce the change described by the staged diff
- keep the public surface backwards compatible
- add coverage where the behavior is non-trivial`;
  }

  // Release notes flow
  if (/release notes/i.test(system)) {
    const commits = [...user.matchAll(/^- [0-9a-f]+ (.+)$/gm)].map((m) => m[1]);
    const features = commits.filter((c) => /^feat/i.test(c));
    const fixes = commits.filter((c) => /^fix/i.test(c));

    const sections: string[] = ["## ✨ Features"];
    if (features.length) {
      sections.push(features.map((c) => `- ${c}`).join("\n"));
    } else {
      sections.push("- (no user-facing features in this range)");
    }
    sections.push("", "## 🐛 Bug Fixes");
    if (fixes.length) {
      sections.push(fixes.map((c) => `- ${c}`).join("\n"));
    } else {
      sections.push("- (no bug fixes in this range)");
    }
    return sections.join("\n");
  }

  return "ok";
}

function cors(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "*",
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors() },
  });
}

console.log(`[mock-openai] listening on http://localhost:${port}/v1`);
console.log(`[mock-openai] models: GET /v1/models`);
console.log(`[mock-openai] chat:   POST /v1/chat/completions`);

// Keep alive
export {};
