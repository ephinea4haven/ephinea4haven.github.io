import test from 'node:test';
import assert from 'node:assert/strict';
import { angularChunkBudgetFailures, mainEntry } from './angular_chunk_budgets.mjs';

const main = 'assets/angular/main-ABC.js';
const budgets = { maxAngularMainChunkGzipBytes: 100000, maxAngularChunkGzipBytes: 85000 };

test('identifies the actual main script, ignoring preloads and script text', () => {
  assert.equal(mainEntry('<link rel="modulepreload" href="/assets/angular/main-OTHER.js"><script src="/assets/angular/main-ABC.js" type="module"></script>'), main);
  assert.throws(() => mainEntry('<link href="/assets/angular/main-ABC.js">'), /found 0/);
  assert.throws(() => mainEntry('<script src="/assets/angular/main-ABC.js"></script><script src="/assets/angular/main-ABC.js"></script>'), /found 2/);
});

test('enforces separate main and lazy chunk gzip limits at their boundaries', () => {
  const chunks = [{ file: main, gzipBytes: 100000 }, { file: 'assets/angular/chunk-DEF.js', gzipBytes: 85000 }];
  assert.deepEqual(angularChunkBudgetFailures(chunks, main, budgets), []);
  const failures = angularChunkBudgetFailures(chunks.map((chunk) => ({ ...chunk, gzipBytes: chunk.gzipBytes + 1 })), main, budgets);
  assert.equal(failures.length, 2);
  assert.match(failures[0], /100001 > 100000/);
  assert.match(failures[1], /85001 > 85000/);
  assert.throws(() => angularChunkBudgetFailures(chunks.slice(1), main, budgets), /missing or duplicated/);
  assert.throws(() => angularChunkBudgetFailures([chunks[0], chunks[0]], main, budgets), /missing or duplicated/);
});
