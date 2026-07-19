import { readFileSync } from "node:fs";

import { encodeFunction, parseAbi, type AbiEntry } from "./abi.ts";
import { emit, parseJsonLines } from "./stream.ts";

const USAGE = [
  "usage: abienc <abi.json> <function> [--args a,b,c] [--jsonl]",
  "       abienc <abi.json> --batch calls.jsonl",
].join("\n");

export function parseArgList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function main(argv: string[]): number {
  const positional: string[] = [];
  let argsRaw: string | undefined;
  let batchPath: string | undefined;
  let jsonl = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--args") {
      index += 1;
      argsRaw = argv[index];
    } else if (token === "--batch") {
      index += 1;
      batchPath = argv[index];
    } else if (token === "--jsonl") {
      jsonl = true;
    } else if (token.startsWith("--")) {
      process.stderr.write(`unknown option: ${token}\n${USAGE}\n`);
      return 2;
    } else {
      positional.push(token);
    }
  }

  if (positional.length === 0) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }

  let abi: AbiEntry[];
  try {
    abi = parseAbi(readFileSync(positional[0], "utf8"));
  } catch (error) {
    process.stderr.write(`error: ${describe(error)}\n`);
    return 1;
  }

  const write = (chunk: string): void => {
    process.stdout.write(chunk);
  };

  try {
    if (batchPath) {
      const requests = parseJsonLines(readFileSync(batchPath, "utf8"));
      for (const request of requests) {
        const call = encodeFunction(abi, request.function, request.args);
        emit({ function: request.function, args: request.args, ...call }, true, write);
      }
      return 0;
    }
    const name = positional[1];
    if (!name) {
      process.stderr.write(`${USAGE}\n`);
      return 2;
    }
    const args = parseArgList(argsRaw);
    const call = encodeFunction(abi, name, args);
    emit({ function: name, args, ...call }, jsonl, write);
    return 0;
  } catch (error) {
    process.stderr.write(`error: ${describe(error)}\n`);
    return 1;
  }
}

if (process.argv[1] && process.argv[1].endsWith("cli.ts")) {
  process.exitCode = main(process.argv.slice(2));
}
