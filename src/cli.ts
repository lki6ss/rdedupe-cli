#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { dedupe, parseJsonLines, recordId, recordText } from './dedupe.ts';

interface CliOptions {
  file: string;
  bucket: number;
  threshold: number;
  textKey: string;
  idKey: string;
  summary: boolean;
}

class UsageError extends Error {}

function usageText(): string {
  return [
    'Usage: rdedupe <responses.jsonl> [options]',
    '',
    'Options:',
    '  --bucket <n>       leading tokens used for the coarse bucket (default: 3)',
    '  --threshold <n>    Jaccard threshold between 0 and 1 (default: 0.82)',
    '  --text-key <name>  field containing response text (default: response)',
    '  --id-key <name>    field containing the record id (default: id)',
    '  --summary          print counts to stderr',
    '  -h, --help         show this help',
  ].join('\n');
}

function requireValue(args: string[], index: number, flag: string): string {
  const value = args[index];
  if (value === undefined) {
    throw new UsageError(`missing value for ${flag}`);
  }
  return value;
}

function parseNumber(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new UsageError(`${flag} must be a number`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: '-',
    bucket: 3,
    threshold: 0.82,
    textKey: 'response',
    idKey: 'id',
    summary: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') {
      console.log(usageText());
      process.exit(0);
    }
    if (arg === '--summary') {
      options.summary = true;
    } else if (arg === '--bucket') {
      options.bucket = parseNumber(requireValue(argv, index + 1, arg), arg);
      index += 1;
    } else if (arg === '--threshold') {
      options.threshold = parseNumber(requireValue(argv, index + 1, arg), arg);
      index += 1;
    } else if (arg === '--text-key') {
      options.textKey = requireValue(argv, index + 1, arg);
      index += 1;
    } else if (arg === '--id-key') {
      options.idKey = requireValue(argv, index + 1, arg);
      index += 1;
    } else if (arg.startsWith('-') && arg !== '-') {
      throw new UsageError(`unknown option ${arg}`);
    } else if (options.file === '-') {
      options.file = arg;
    } else {
      throw new UsageError('only one input file is supported');
    }
  }
  if (options.bucket < 1) {
    throw new UsageError('--bucket must be at least 1');
  }
  if (options.threshold < 0 || options.threshold > 1) {
    throw new UsageError('--threshold must be between 0 and 1');
  }
  return options;
}

async function readSource(path: string): Promise<string> {
  if (path !== '-') {
    return readFile(path, 'utf8');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<number> {
  try {
    const options = parseArgs(process.argv.slice(2));
    const source = await readSource(options.file);
    const records = parseJsonLines(source);
    const clusters = dedupe(records, {
      bucketSize: options.bucket,
      threshold: options.threshold,
      textKey: options.textKey,
      idKey: options.idKey,
    });
    const output = clusters.map((cluster, index) =>
      JSON.stringify({
        id: recordId(cluster.representative, options.idKey, index),
        text: recordText(cluster.representative, options.textKey),
        duplicates: cluster.members.length - 1,
      }),
    );
    process.stdout.write(output.length > 0 ? `${output.join('\n')}\n` : '');
    if (options.summary) {
      process.stderr.write(
        `rows=${records.length} unique=${clusters.length} duplicates=${records.length - clusters.length}\n`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`${error.message}\n${usageText()}\n`);
      return 2;
    }
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return 1;
  }
}

const exitCode = await main();
process.exitCode = exitCode;
