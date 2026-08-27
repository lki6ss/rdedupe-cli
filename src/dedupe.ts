export interface ResponseRecord {
  id?: string;
  response?: string;
  text?: string;
  [key: string]: unknown;
}

export interface DedupeOptions {
  bucketSize?: number;
  threshold?: number;
  textKey?: string;
  idKey?: string;
}

export interface ResponseCluster {
  key: string;
  representative: ResponseRecord;
  members: ResponseRecord[];
  normalized: string;
  tokens: string[];
}

export class InputFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputFormatError';
  }
}

export function normalizeResponse(input: string): string {
  return input
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(normalized: string): string[] {
  if (normalized.length === 0) {
    return [];
  }
  return normalized.split(' ');
}

export function makeShingles(tokens: string[], size: number): Set<string> {
  const width = Math.max(1, Math.trunc(size));
  const shingles = new Set<string>();
  if (tokens.length === 0) {
    return shingles;
  }
  if (tokens.length < width) {
    shingles.add(tokens.join(' '));
    return shingles;
  }
  for (let index = 0; index <= tokens.length - width; index += 1) {
    shingles.add(tokens.slice(index, index + width).join(' '));
  }
  return shingles;
}

export function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) {
    return 1;
  }
  if (left.size === 0 || right.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const value of left) {
    if (right.has(value)) {
      shared += 1;
    }
  }
  return shared / (left.size + right.size - shared);
}

export function bucketKey(tokens: string[], bucketSize: number): string {
  const width = Math.max(1, Math.trunc(bucketSize));
  if (tokens.length === 0) {
    return '';
  }
  return tokens.slice(0, width).join(' ');
}

export function recordText(record: ResponseRecord, textKey = 'response'): string {
  const value = record[textKey];
  if (typeof value === 'string') {
    return value;
  }
  if (typeof record.text === 'string') {
    return record.text;
  }
  if (typeof record.response === 'string') {
    return record.response;
  }
  throw new InputFormatError(`record is missing a string '${textKey}' field`);
}

export function recordId(record: ResponseRecord, idKey: string, index: number): string {
  const value = record[idKey];
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return `row-${index + 1}`;
}
