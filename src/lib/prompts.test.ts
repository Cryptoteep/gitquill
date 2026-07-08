import { describe, expect, it } from "vitest";
import {
  commitSystemPrompt,
  commitUserPrompt,
  releaseSystemPrompt,
  releaseUserPrompt,
} from "./prompts.js";

describe("commitSystemPrompt", () => {
  it("conventional=true mentions Conventional Commits, feat, and imperative", () => {
    const p = commitSystemPrompt({ conventional: true, language: "en" });
    expect(p).toContain("Conventional Commits");
    expect(p).toContain("feat");
    expect(p).toContain("imperative");
  });

  it("conventional=false does NOT mention Conventional Commits and contains 'imperative subject'", () => {
    const p = commitSystemPrompt({ conventional: false, language: "en" });
    expect(p).not.toContain("Conventional Commits");
    expect(p).toContain("imperative subject");
  });

  it("embeds type/scope hints and the language when provided", () => {
    const p = commitSystemPrompt({
      conventional: true,
      language: "ru",
      typeHint: "fix",
      scopeHint: "auth",
    });
    expect(p).toContain('type should be "fix"');
    expect(p).toContain('scope should be "auth"');
    expect(p).toContain("in ru");
  });
});

describe("commitUserPrompt", () => {
  const diff = "diff --git a/foo b/foo\n+added line\n-removed line";

  it("includes the diff and the 'N characters' clause when emitBody=true", () => {
    const p = commitUserPrompt(diff, { maxLength: 72, emitBody: true });
    expect(p).toContain("72 characters");
    expect(p).toContain(diff);
  });

  it("instructs to emit ONLY the subject line when emitBody=false", () => {
    const p = commitUserPrompt(diff, { maxLength: 50, emitBody: false });
    expect(p).toContain("ONLY the subject line");
    expect(p).toContain("50 characters");
  });
});

describe("releaseSystemPrompt", () => {
  it("groupByType=true mentions Features, Bug Fixes, and contributor", () => {
    const p = releaseSystemPrompt({
      groupByType: true,
      includeContributors: true,
      language: "en",
    });
    expect(p).toContain("Features");
    expect(p).toContain("Bug Fixes");
    expect(p).toContain("contributor");
  });

  it("groupByType=false uses a flat bullet list, in the requested language, and disables contributors", () => {
    const p = releaseSystemPrompt({
      groupByType: false,
      includeContributors: false,
      language: "es",
    });
    expect(p).toContain("flat bullet list");
    expect(p).toContain("in es");
    // The source instructs the model NOT to include contributors via the
    // literal phrase "Do not include contributor names." (the enabling
    // "Append contributor names" clause must NOT appear).
    expect(p).not.toContain("Append contributor names");
    expect(p).toContain("Do not include contributor names");
  });
});

describe("releaseUserPrompt", () => {
  const commits = [
    {
      hash: "abcdef1234567890",
      author: "x",
      date: "2024-01-01",
      message: "feat: a",
    },
  ];

  it("starts with 'Range:' and contains the version header plus each commit's short hash + message", () => {
    const p = releaseUserPrompt(commits, {
      from: "v1.0.0",
      to: "v1.1.0",
      project: "gitquill",
      version: "1.1.0",
    });
    expect(p.startsWith("Range:")).toBe(true);
    expect(p).toContain("Range: v1.0.0..v1.1.0");
    expect(p).toContain("# gitquill — 1.1.0");
    expect(p).toContain("abcdef1"); // first 7 chars of the hash
    expect(p).toContain("feat: a");
  });

  it("shows an unreleased header when no version is provided", () => {
    const p = releaseUserPrompt([], {
      from: "a",
      to: "b",
      project: "acme",
    });
    expect(p).toContain("# acme (unreleased)");
  });
});
