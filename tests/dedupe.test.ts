import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bucketKey,
  dedupe,
  jaccard,
  makeShingles,
  normalizeResponse,
  parseJsonLines,
  tokenizeNormalized,
} from '../src/dedupe.ts';

test('normalizeResponse lowercases and removes punctuation', () => {
  assert.equal(normalizeResponse('  Schedule, the CRON job! '), 'schedule the cron job');
});

test('tokenizeNormalized handles empty text', () => {
  assert.deepEqual(tokenizeNormalized(''), []);
  assert.deepEqual(tokenizeNormalized('cron job'), ['cron', 'job']);
});

test('makeShingles uses the requested width', () => {
  const shingles = makeShingles(['run', 'cron', 'job'], 2);
  assert.deepEqual([...shingles].sort(), ['cron job', 'run cron']);
});

test('jaccard returns one for identical sets', () => {
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['a', 'b'])), 1);
});

test('bucketKey keeps leading tokens', () => {
  assert.equal(bucketKey(['run', 'cron', 'job', 'nightly'], 3), 'run cron job');
});

test('dedupe groups near-identical responses', () => {
  const records = [
    { id: 'a', response: 'Schedule the cron job at midnight.' },
    { id: 'b', response: 'Schedule the cron job at midnight!' },
    { id: 'c', response: 'Send a weekly digest every Monday.' },
  ];
  const clusters = dedupe(records, { bucketSize: 3, threshold: 0.8 });
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].members.length, 2);
  assert.equal(clusters[1].members.length, 1);
});

test('parseJsonLines rejects non-object rows', () => {
  assert.throws(() => parseJsonLines('[]\n'), /expected a JSON object/);
});

test('parseJsonLines skips blank lines', () => {
  const records = parseJsonLines('{"id":"a","response":"run cron"}\n\n');
  assert.equal(records.length, 1);
});
