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

type WorkingCluster = ResponseCluster & { shingles: Set<string> };

export function dedupe(records: ResponseRecord[], options: DedupeOptions = {}): ResponseCluster[] {
  const bucketSize = Math.max(1, Math.trunc(options.bucketSize ?? 3));
  const threshold = Math.min(1, Math.max(0, options.threshold ?? 0.82));
  const textKey = options.textKey ?? 'response';
  const idKey = options.idKey ?? 'id';
  const clusters: WorkingCluster[] = [];
  const buckets = new Map<string, WorkingCluster[]>();
  records.forEach((record, index) => {
    const text = recordText(record, textKey);
    const normalized = normalizeResponse(text);
    const tokens = tokenizeNormalized(normalized);
    const shingles = makeShingles(tokens, 3);
    const key = bucketKey(tokens, bucketSize);
    const candidates = buckets.get(key) ?? [];
    let match: WorkingCluster | undefined;
    for (const candidate of candidates) {
      if (jaccard(shingles, candidate.shingles) >= threshold) {
        match = candidate;
        break;
      }
    }
    if (match !== undefined) {
      match.members.push(record);
      return;
    }
    const cluster: WorkingCluster = {
      key: `${key || 'empty'}:${recordId(record, idKey, index)}`,
      representative: record,
      members: [record],
      normalized,
      tokens,
      shingles,
    };
    clusters.push(cluster);
    candidates.push(cluster);
    buckets.set(key, candidates);
  });
  return clusters.map((cluster) => ({
    key: cluster.key,
    representative: cluster.representative,
    members: cluster.members,
    normalized: cluster.normalized,
    tokens: cluster.tokens,
  }));
}

export function parseJsonLines(source: string): ResponseRecord[] {
  const records: ResponseRecord[] = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(trimmed);
    } catch {
      throw new InputFormatError(`line ${index + 1}: invalid JSON`);
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new InputFormatError(`line ${index + 1}: expected a JSON object`);
    }
    records.push(value as ResponseRecord);
  });
  return records;
}
