import chalk from "chalk";

/**
 * A tiny logger so we never sprinkle raw console.* calls across commands.
 * Keeps output quiet when --json is requested and colors respect TTY.
 */

const isTTY = process.stdout.isTTY;

type Level = "info" | "success" | "warn" | "error" | "debug" | "dim";

const palette: Record<Level, (s: string) => string> = {
  info: (s) => (isTTY ? chalk.cyan(s) : s),
  success: (s) => (isTTY ? chalk.green(s) : s),
  warn: (s) => (isTTY ? chalk.yellow(s) : s),
  error: (s) => (isTTY ? chalk.red(s) : s),
  debug: (s) => (isTTY ? chalk.magenta(s) : s),
  dim: (s) => (isTTY ? chalk.dim(s) : s),
};

let verbose = false;

export function setVerbose(v: boolean) {
  verbose = v;
}

function stamp(): string {
  return new Date().toISOString().slice(11, 19);
}

export const log = {
  info: (msg: string) => console.log(palette.info(`ℹ ${msg}`)),
  success: (msg: string) => console.log(palette.success(`✔ ${msg}`)),
  warn: (msg: string) => console.log(palette.warn(`⚠ ${msg}`)),
  error: (msg: string) => console.error(palette.error(`✖ ${msg}`)),
  debug: (msg: string) => {
    if (verbose) console.log(palette.debug(`· [${stamp()}] ${msg}`));
  },
  dim: (msg: string) => console.log(palette.dim(msg)),
  raw: (msg: string) => console.log(msg),
};
