import { Command } from "commander";
import { loadConfig } from "./lib/config.js";
import { log, setVerbose } from "./lib/logger.js";
import { runCommit } from "./commands/commit.js";
import { runRelease } from "./commands/release.js";
import {
  applyPreset,
  printPath,
  resetConfig,
  setKey,
  showConfig,
} from "./commands/config.js";
import { runDoctor } from "./commands/doctor.js";

const pkg = {
  name: "gitquill",
  version: "0.1.0",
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
  .option("--non-conventional", "Skip Conventional Commits formatting.")
  .option("-y, --yes", "Commit without asking for confirmation.")
  .option("-e, --edit", "Open $EDITOR before committing.")
  .option("--dry-run", "Print the message without committing.")
  .option("--max-length <n>", "Override max subject length.", (v) => Number(v))
  .action(async (opts) => {
    setVerbose(program.opts().verbose);
    const config = loadConfig();
    const conventional = opts.conventional === false ? false : undefined;
    await runCommit(config, {
      all: opts.all,
      body: opts.body,
      language: opts.language,
      conventional,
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
  .option("--version <v>", "Label the notes with a version.")
  .option("--language <tag>", "Override the output language.")
  .option("--flat", "Do not group by Conventional Commit type.")
  .option("--no-contributors", "Omit contributor names.")
  .option("--out <file>", "Write the notes to a file.")
  .option("--dry-run", "List the commits without generating notes.")
  .action(async (opts) => {
    setVerbose(program.opts().verbose);
    const config = loadConfig();
    await runRelease(config, {
      from: opts.from,
      to: opts.to,
      version: opts.version,
      language: opts.language,
      flat: opts.flat,
      noContributors: opts.contributors === false,
      out: opts.out,
      dryRun: opts.dryRun,
    });
  });

const configCmd = program.command("config").description("Inspect & edit configuration.");

configCmd
  .command("show")
  .description("Print the current configuration.")
  .action(() => {
    setVerbose(program.opts().verbose);
    showConfig();
  });

configCmd
  .command("path")
  .description("Print the config file path.")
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
  .description("Restore default configuration.")
  .action(() => {
    setVerbose(program.opts().verbose);
    resetConfig();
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
