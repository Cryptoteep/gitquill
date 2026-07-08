import { Command } from "commander";
import { loadConfig } from "./lib/config.js";
import { log, setVerbose } from "./lib/logger.js";
import { runCommit } from "./commands/commit.js";
import { runRelease } from "./commands/release.js";
import {
  applyPreset,
  initRepoOverride,
  printPath,
  resetConfig,
  setKey,
  showConfig,
} from "./commands/config.js";
import { runDoctor } from "./commands/doctor.js";

const pkg = {
  name: "gitquill",
  version: "0.2.0",
  description:
    "Privacy-first CLI for AI-generated commit messages & release notes.",
};

const program = new Command();

program
  .name("gitquill")
  .description(pkg.description)
  .version(pkg.version, "-v, --version")
  .option("--verbose", "Verbose debug output.", false);

program
  .command("commit")
  .description("Generate a commit message from staged changes and commit it.")
  .option("-a, --all", "Stage all changes first (git add -A).")
  .option("--no-body", "Generate a subject line only.")
  .option("--language <tag>", "Override the output language (BCP-47).")
  .option("--no-conventional", "Skip Conventional Commits formatting.")
  .option("--type <t>", "Hint the Conventional Commit type (feat, fix, ...).")
  .option("--scope <s>", "Hint the scope to use in the subject.")
  .option("--max-diff <n>", "Override the staged-diff size cap (characters).", (v) => Number(v))
  .option("-y, --yes", "Commit without asking for confirmation.")
  .option("-e, --edit", "Open $EDITOR before committing.")
  .option("--dry-run", "Print the message without committing.")
  .option("--max-length <n>", "Override max subject length.", (v) => Number(v))
  .action(async (opts) => {
    setVerbose(program.opts().verbose);
    const config = loadConfig();
    await runCommit(config, {
      all: opts.all,
      body: opts.body,
      language: opts.language,
      conventional: opts.conventional,
      typeHint: opts.type,
      scopeHint: opts.scope,
      maxDiff: opts.maxDiff,
      yes: opts.yes,
      edit: opts.edit,
      dryRun: opts.dryRun,
      maxLength: opts.maxLength,
    });
  });

program
  .command("release")
  .description("Generate Markdown release notes from a commit range.")
  .option("--from <ref>", "Start of range (default: latest tag or HEAD~20).")
  .option("--to <ref>", "End of range (default: HEAD).")
  .option("--tag <v>", "Label the notes with a version/tag (e.g. v1.2.0).")
  .option("--language <tag>", "Override the output language.")
  .option("--flat", "Do not group by Conventional Commit type.")
  .option("--no-contributors", "Omit contributor names.")
  .option("--no-header", "Do not prepend a `# project — version` header.")
  .option("--out <file>", "Write the notes to a file.")
  .option("--dry-run", "List the commits without generating notes.")
  .action(async (opts) => {
    setVerbose(program.opts().verbose);
    const config = loadConfig();
    await runRelease(config, {
      from: opts.from,
      to: opts.to,
      version: opts.tag,
      language: opts.language,
      flat: opts.flat,
      noContributors: opts.contributors === false,
      noHeader: opts.header === false,
      out: opts.out,
      dryRun: opts.dryRun,
    });
  });

const configCmd = program.command("config").description("Inspect & edit configuration.");

configCmd
  .command("show")
  .description("Print the current configuration (global + repo-local merged).")
  .action(() => {
    setVerbose(program.opts().verbose);
    showConfig();
  });

configCmd
  .command("path")
  .description("Print the global config file path.")
  .action(() => {
    printPath();
  });

configCmd
  .command("set <key> <value>")
  .description('Set a dotted key, e.g. "provider.model" "llama3.1".')
  .action((key: string, value: string) => {
    setVerbose(program.opts().verbose);
    setKey(key, value);
  });

configCmd
  .command("provider <name>")
  .description("Apply a provider preset: openai | ollama | groq | openrouter | lmstudio.")
  .action((name: string) => {
    setVerbose(program.opts().verbose);
    applyPreset(name);
  });

configCmd
  .command("reset")
  .description("Restore default global configuration.")
  .action(() => {
    setVerbose(program.opts().verbose);
    resetConfig();
  });

configCmd
  .command("init")
  .description("Write a starter repo-local .gitquill.json override.")
  .option("--force", "Overwrite an existing .gitquill.json.")
  .action((opts: { force?: boolean }) => {
    setVerbose(program.opts().verbose);
    initRepoOverride(opts.force ?? false);
  });

program
  .command("doctor")
  .description("Diagnose the local gitquill setup.")
  .action(async () => {
    setVerbose(program.opts().verbose);
    await runDoctor();
  });

program.parseAsync(process.argv).catch((err) => {
  log.error(err instanceof Error ? err.message : String(err));
  if (program.opts().verbose && err instanceof Error && err.stack) {
    log.dim(err.stack);
  }
  process.exit(1);
});
