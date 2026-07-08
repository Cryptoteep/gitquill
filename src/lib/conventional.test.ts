import { describe, expect, it } from "vitest";
import type { ConventionalType } from "../types.js";
import {
  clampSubject,
  formatHeader,
  parseConventional,
  TYPE_LABELS,
  TYPE_ORDER,
} from "./conventional.js";

const ALL_TYPES: ConventionalType[] = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert",
];

describe("TYPE_LABELS", () => {
  it("has all 11 conventional types with non-empty labels", () => {
    expect(Object.keys(TYPE_LABELS)).toHaveLength(11);
    for (const t of ALL_TYPES) {
      expect(typeof TYPE_LABELS[t]).toBe("string");
      expect(TYPE_LABELS[t].length).toBeGreaterThan(0);
    }
  });
});

describe("TYPE_ORDER", () => {
  it("has length 11 and starts with feat", () => {
    expect(TYPE_ORDER).toHaveLength(11);
    expect(TYPE_ORDER[0]).toBe("feat");
  });

  it("contains every type exactly once", () => {
    expect(new Set(TYPE_ORDER).size).toBe(11);
    for (const t of ALL_TYPES) {
      expect(TYPE_ORDER).toContain(t);
    }
  });
});

describe("parseConventional", () => {
  it("parses well-formed headers", () => {
    expect(parseConventional("feat(api): add x")).toEqual({
      type: "feat",
      scope: "api",
      breaking: false,
      description: "add x",
    });
    expect(parseConventional("fix: patch leak")).toEqual({
      type: "fix",
      scope: undefined,
      breaking: false,
      description: "patch leak",
    });
    expect(parseConventional("feat(scope)!: break it")).toEqual({
      type: "feat",
      scope: "scope",
      breaking: true,
      description: "break it",
    });
    expect(parseConventional("docs: typo")).toEqual({
      type: "docs",
      scope: undefined,
      breaking: false,
      description: "typo",
    });
  });

  it("returns null for junk input", () => {
    expect(parseConventional("random text")).toBeNull();
    expect(parseConventional("notatype: x")).toBeNull();
    expect(parseConventional("feat:")).toBeNull(); // empty description
    expect(parseConventional(": no type")).toBeNull();
    expect(parseConventional("")).toBeNull();
  });

  it("resolves type aliases to canonical types", () => {
    expect(parseConventional("feature: add a")?.type).toBe("feat");
    expect(parseConventional("bugfix: leak")?.type).toBe("fix");
    expect(parseConventional("bug: leak")?.type).toBe("fix");
    expect(parseConventional("hotfix: leak")?.type).toBe("fix");
    expect(parseConventional("documentation: readme")?.type).toBe("docs");
    expect(parseConventional("doc: readme")?.type).toBe("docs");
    expect(parseConventional("optimization: faster")?.type).toBe("perf");
    expect(parseConventional("optimisation: faster")?.type).toBe("perf");
    expect(parseConventional("testing: more tests")?.type).toBe("test");
    expect(parseConventional("tests: more tests")?.type).toBe("test");
    expect(parseConventional("dependency: bump")?.type).toBe("build");
    expect(parseConventional("dependencies: bump")?.type).toBe("build");
    expect(parseConventional("cleanup: reorder")?.type).toBe("refactor");
    expect(parseConventional("formatting: spaces")?.type).toBe("style");
  });

  it("captures scope, breaking flag, and description", () => {
    const breaking = parseConventional("feat(auth)!: drop legacy");
    expect(breaking).not.toBeNull();
    expect(breaking?.scope).toBe("auth");
    expect(breaking?.breaking).toBe(true);
    expect(breaking?.description).toBe("drop legacy");

    const plain = parseConventional("fix: quiet crash");
    expect(plain?.scope).toBeUndefined();
    expect(plain?.breaking).toBe(false);
  });

  it("is case-insensitive on the type token", () => {
    expect(parseConventional("FEAT: x")?.type).toBe("feat");
    expect(parseConventional("Fix(API): y")?.type).toBe("fix");
    expect(parseConventional("DOCS: z")?.type).toBe("docs");
  });

  it("trims surrounding whitespace", () => {
    const parsed = parseConventional("   feat(api): add x   ");
    expect(parsed).toEqual({
      type: "feat",
      scope: "api",
      breaking: false,
      description: "add x",
    });
  });
});

describe("clampSubject", () => {
  it("returns the subject unchanged when length <= max", () => {
    expect(clampSubject("hello", 10)).toBe("hello");
    expect(clampSubject("hello", 5)).toBe("hello");
    expect(clampSubject("", 5)).toBe("");
  });

  it("truncates with a single ellipsis char and never exceeds max", () => {
    const out = clampSubject("abcdefghij", 6);
    expect(out).toHaveLength(6);
    expect(out.endsWith("…")).toBe(true);
    expect([...out].filter((c) => c === "…")).toHaveLength(1);
    expect(out).toBe("abcde…");
  });

  it("truncates a longer sentence within the limit", () => {
    const out = clampSubject("hello world this is a long subject", 10);
    expect(out.length).toBeLessThanOrEqual(10);
    expect(out.endsWith("…")).toBe(true);
  });

  it("handles max smaller than the ellipsis length sensibly (no negative slice)", () => {
    // max=0 → slice(0, max(0, -1)) = slice(0,0) = "" + "…" = "…"
    const out0 = clampSubject("abcdefghij", 0);
    expect(typeof out0).toBe("string");
    expect(out0).toBe("…");
    expect(out0.length).toBeGreaterThanOrEqual(0);

    // max=1 → "" + "…" = "…" (length 1, fits)
    const out1 = clampSubject("abcdefghij", 1);
    expect(out1).toBe("…");
    expect(out1.length).toBe(1);
  });
});

describe("formatHeader", () => {
  it("round-trips with parseConventional for well-formed input", () => {
    const cases = [
      "feat(api): add x",
      "fix: patch leak",
      "feat(scope)!: break it",
      "docs: typo",
      "chore(deps): bump",
      "perf: faster",
    ];
    for (const c of cases) {
      const parsed = parseConventional(c);
      expect(parsed, `expected to parse: ${c}`).not.toBeNull();
      expect(formatHeader(parsed!)).toBe(c);
    }
  });

  it("includes ! when breaking", () => {
    expect(
      formatHeader({ type: "feat", breaking: true, description: "drop x" }),
    ).toBe("feat!: drop x");
  });

  it("omits scope when absent", () => {
    expect(
      formatHeader({ type: "fix", breaking: false, description: "patch" }),
    ).toBe("fix: patch");
  });

  it("includes scope when present", () => {
    expect(
      formatHeader({
        type: "fix",
        scope: "auth",
        breaking: false,
        description: "patch",
      }),
    ).toBe("fix(auth): patch");
  });
});
