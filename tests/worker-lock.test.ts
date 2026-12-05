import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { acquireWorkerLock } from '../server/worker-lock.js';

test('a second worker cannot take a live data directory; normal shutdown releases ownership', () => {
  const directory = mkdtempSync(join(tmpdir(), 'oakspan-lock-'));
  let release: (() => void) | undefined;
  try {
    release = acquireWorkerLock(directory);
    assert.throws(() => acquireWorkerLock(directory), /Another Oakspan worker/u);
    release();
    release = acquireWorkerLock(directory);
    assert.throws(() => acquireWorkerLock(directory), /Another Oakspan worker/u);
  } finally {
    release?.();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a terminated worker does not permanently block research recovery', () => {
  const directory = mkdtempSync(join(tmpdir(), 'oakspan-lock-crash-'));
  let release: (() => void) | undefined;
  try {
    const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e',
      "import { acquireWorkerLock } from './server/worker-lock.ts'; acquireWorkerLock(process.argv[1]);", directory], { encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
    release = acquireWorkerLock(directory);
    assert.throws(() => acquireWorkerLock(directory), /Another Oakspan worker/u);
  } finally {
    release?.();
    rmSync(directory, { recursive: true, force: true });
  }
});
