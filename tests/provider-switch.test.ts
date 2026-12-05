import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RESEARCH_PROVIDERS, type ResearchProviderId } from '../shared/research-provider.js';
import { openResearchStore, type ResearchStore, type ResearchUsage } from '../server/research-store.js';

function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'oakspan-provider-switch-'));
  let current: ResearchStore | undefined;
  function close() { current?.close(); current = undefined; }
  t.after(() => { close(); rmSync(directory, { recursive: true, force: true }); });
  return {
    directory, close,
    open(provider?: ResearchProviderId) {
      close();
      current = openResearchStore(directory, { provider, now: () => new Date('2026-01-10T12:00:00.000Z') });
      return current;
    },
  };
}
const usage: ResearchUsage = { inputTokens: 10_000, outputTokens: 100, searchCalls: 1, costMicros: 17_950 };
function settle(store: ResearchStore, runId: string, callUsage = usage) {
  const call = store.reserveCall(runId)!;
  assert.ok(call);
  store.settleCall(call.id, { usage: callUsage, candidates: [], excludedWebsites: [], requestId: 'request_switch_test', responseId: 'response_switch_test' });
}
function finding(index: number) {
  const website = `https://provider-switch-roofer-${index}.com/contact`;
  return { name: `Synthetic Roofer ${index}`, website, locality: 'Durham, NC', observation: 'The inspected contact page requests a phone call for estimates.', uncertainty: 'Only the cited public contact page was inspected; a form elsewhere may have been missed.', sources: [{ url: website, title: 'Contact and estimates' }] };
}

test('new authorizations default to pinned Anthropic and survive same-provider restarts', (t) => {
  const f = fixture(t);
  let store = f.open();
  const run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  store.setSchedule(true);
  assert.equal(run.provider, 'anthropic');
  assert.equal(run.model, RESEARCH_PROVIDERS.anthropic.model);
  store = f.open();
  assert.equal(store.nextRun()?.id, run.id);
  assert.equal(store.snapshot().scheduled, true);
  assert.ok(store.reserveCall(run.id));
});

for (const state of ['queued', 'running', 'paused'] as const) {
  test(`provider switching closes ${state} authorization and never resurrects it when switched back`, (t) => {
    const f = fixture(t);
    let store = f.open('openai');
    const run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
    store.setSchedule(true);
    if (state === 'paused') store.pauseRun(run.id);
    if (state === 'running') {
      const call = store.reserveCall(run.id)!;
      store.settleCall(call.id, { usage, candidates: [finding(0)], excludedWebsites: [], requestId: 'request_partial', responseId: 'response_partial' });
      assert.equal(store.snapshot().runs[0].status, 'running');
    }
    store = f.open('anthropic');
    const snapshot = store.snapshot();
    assert.equal(snapshot.scheduled, false);
    assert.equal(snapshot.nextRunAt, null);
    assert.equal(snapshot.runs[0].status, 'failed');
    assert.equal(snapshot.runs[0].provider, 'openai');
    assert.equal(snapshot.runs[0].model, RESEARCH_PROVIDERS.openai.model);
    assert.equal(store.nextRun(), null);
    assert.equal(store.reserveCall(run.id), null);
    assert.throws(() => store.resumeRun(run.id), /different provider or model/u);
    const authorized = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
    assert.equal(authorized.provider, 'anthropic');
    store = f.open('openai');
    assert.equal(store.nextRun(), null);
    assert.equal(store.reserveCall(run.id), null);
    assert.equal(store.reserveCall(authorized.id), null);
    assert.equal(store.snapshot().scheduled, false);
  });
}

test('submitted prior-provider requests retain unknown liability and block new authorizations', (t) => {
  const f = fixture(t);
  let store = f.open('openai');
  const run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  store.setSchedule(true);
  const call = store.reserveCall(run.id)!;
  store = f.open('anthropic');
  assert.equal(store.calls()[0].id, call.id);
  assert.equal(store.calls()[0].status, 'unknown');
  assert.equal(store.snapshot().runs[0].status, 'needs_review');
  assert.equal(store.snapshot().spend.reserved, 1);
  assert.equal(store.snapshot().scheduled, false);
  assert.throws(() => store.queueRun({ budgetUsd: 3, maxCandidates: 10 }), /investigat|uncertain|review/u);
  store.resolveUnknown(run.id, 'Founder checked the original provider usage and conservatively allocates the held dollar.');
  assert.equal(store.snapshot().spend.actual, 1);
  assert.equal(store.snapshot().spend.reserved, 0);
  assert.equal(store.snapshot().scheduled, false);
  assert.equal(store.queueRun({ budgetUsd: 3, maxCandidates: 10 }).provider, 'anthropic');
});

test('switching providers preserves the shared monthly spending ceiling', (t) => {
  const f = fixture(t);
  let store = f.open('openai');
  for (let index = 0; index < 115; index++) {
    const run = store.queueRun({ budgetUsd: 1, maxCandidates: 1 });
    settle(store, run.id, { inputTokens: 800_000, outputTokens: 6000, searchCalls: 2, costMicros: 647_000 });
  }
  assert.equal(store.snapshot().spend.actual, 74.405);
  store.setSchedule(true);
  store = f.open('anthropic');
  assert.equal(store.snapshot().spend.actual, 74.405);
  assert.equal(store.snapshot().scheduled, false);
  assert.throws(() => store.queueRun({ budgetUsd: 3, maxCandidates: 10 }), /monthly/u);
});

test('same-provider model changes revoke queued authorization and scheduling', (t) => {
  const f = fixture(t);
  let store = f.open('anthropic');
  const run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  store.setSchedule(true);
  f.close();
  const db = new DatabaseSync(join(f.directory, 'research.sqlite'));
  try {
    db.prepare('UPDATE research_settings SET model = ? WHERE id = 1').run('previous-model');
    db.prepare('UPDATE research_runs SET model = ? WHERE id = ?').run('previous-model', run.id);
  } finally { db.close(); }
  store = f.open('anthropic');
  assert.equal(store.snapshot().runs[0].status, 'failed');
  assert.equal(store.snapshot().scheduled, false);
  assert.equal(store.reserveCall(run.id), null);
});

test('legacy database migration pins old authorizations to OpenAI without transferring spending permission', (t) => {
  const f = fixture(t);
  const db = new DatabaseSync(join(f.directory, 'research.sqlite'));
  try {
    db.exec(`
      CREATE TABLE research_runs (
        id TEXT PRIMARY KEY, status TEXT NOT NULL, max_candidates INTEGER NOT NULL, budget_micros INTEGER NOT NULL,
        spent_micros INTEGER NOT NULL DEFAULT 0, reserved_micros INTEGER NOT NULL DEFAULT 0,
        calls INTEGER NOT NULL DEFAULT 0, candidate_count INTEGER NOT NULL DEFAULT 0,
        message TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE research_settings (id INTEGER PRIMARY KEY, scheduled INTEGER NOT NULL DEFAULT 0, next_run_at TEXT);
      INSERT INTO research_runs VALUES ('legacy-run', 'queued', 10, 3000000, 0, 0, 0, 0, 'Legacy authorization', '2026-01-10T12:00:00.000Z', '2026-01-10T12:00:00.000Z');
      INSERT INTO research_settings VALUES (1, 1, '2026-01-11T12:00:00.000Z');
      PRAGMA user_version = 1;
    `);
  } finally { db.close(); }
  let store = f.open();
  const legacy = store.snapshot().runs[0];
  assert.equal(legacy.provider, 'openai');
  assert.equal(legacy.model, RESEARCH_PROVIDERS.openai.model);
  assert.equal(legacy.status, 'failed');
  assert.equal(store.snapshot().scheduled, false);
  assert.equal(store.nextRun(), null);
  store = f.open();
  assert.equal(store.snapshot().runs[0].status, 'failed');
  assert.equal(store.queueRun({ budgetUsd: 3, maxCandidates: 10 }).provider, 'anthropic');
});

test('Anthropic aggregate hosted-tool output settles without an OpenAI-only token bound', (t) => {
  const store = fixture(t).open();
  const run = store.queueRun({ budgetUsd: 3, maxCandidates: 1 });
  settle(store, run.id, { inputTokens: 600_000, outputTokens: 18_000, searchCalls: 2, costMicros: 710_000 });
  assert.equal(store.snapshot().runs[0].status, 'completed');
  assert.equal(store.snapshot().spend.actual, 0.71);
  assert.equal(store.snapshot().spend.reserved, 0);
});

test('switching providers cannot reset or expand the ten-candidate pilot', (t) => {
  const f = fixture(t);
  let store = f.open('openai');
  for (let index = 0; index < 5; index++) {
    const run = store.queueRun({ budgetUsd: 1, maxCandidates: 2 });
    const call = store.reserveCall(run.id)!;
    store.settleCall(call.id, { usage, candidates: [finding(index * 2), finding(index * 2 + 1)], excludedWebsites: [], requestId: `request_pilot_${index}`, responseId: `response_pilot_${index}` });
  }
  assert.equal(store.snapshot().pilotCount, 10);
  store = f.open('anthropic');
  assert.equal(store.snapshot().pilotCount, 10);
  assert.equal(store.snapshot().candidates.length, 10);
  assert.throws(() => store.queueRun({ budgetUsd: 3, maxCandidates: 10 }), /pilot|candidate/u);
});
