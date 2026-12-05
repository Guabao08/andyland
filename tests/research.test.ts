import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { RESEARCH_MODEL } from '../shared/research.js';
import { ApiError } from '../server/validation.js';
import { canonicalBusinessHost, openResearchStore, type CandidateInput, type ResearchStore, type ReservedCall, type ResearchUsage } from '../server/research-store.js';
import { createResearchProvider, parseResearchResponse, ResearchProviderError, type ResearchProvider, type ResearchProviderResult } from '../server/research-provider.js';
import { ResearchWorker } from '../server/research-worker.js';

const usage: ResearchUsage = { inputTokens: 10_000, outputTokens: 100, searchCalls: 1, costMicros: 17_950 };
function fixture(t: TestContext, now?: () => Date) {
  const directory = mkdtempSync(join(tmpdir(), 'oakspan-research-'));
  const connections = new Set<ResearchStore>();
  const workers: ResearchWorker[] = [];
  function open() { const store = openResearchStore(directory, { now, provider: 'openai' }); connections.add(store); return store; }
  const store = open();
  t.after(async () => {
    for (const worker of workers) await worker.stop();
    for (const connection of connections) connection.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return { directory, store, open, workers, close(connection: ResearchStore) { connection.close(); connections.delete(connection); } };
}
function finding(index = 1, website = `https://roofing-${index}.com/contact`): CandidateInput {
  return { name: `Evidence Roofer ${index}`, website, locality: 'Durham, North Carolina — The service-area page lists Durham.', observation: 'The inspected contact page invites visitors to call to request an estimate. An online request form was not found on that inspected page.', uncertainty: 'Only the public contact and service-area pages were inspected. A form may exist elsewhere or require client-side rendering; founder must verify.', sources: [{ url: website, title: 'Contact and estimates' }] };
}
function settle(store: ResearchStore, call: ReservedCall, candidates: CandidateInput[], excludedWebsites: string[] = [], callUsage = usage) {
  store.settleCall(call.id, { candidates, excludedWebsites, usage: callUsage, requestId: `req_${call.id}`, responseId: `resp_${call.id}` });
}
function completedResponse(candidates = [{ name: 'Evidence Roofing', website: 'https://evidence-roofing.com/contact', locality: 'Durham, NC', locationEvidence: 'Its service-area page lists Durham.', observation: 'The inspected contact page asks estimate seekers to call; no request form was found on that page.', uncertainty: 'Only the cited pages were inspected. A form elsewhere or delayed rendering may have been missed.', sources: [{ url: 'https://evidence-roofing.com/contact', title: 'Contact Evidence Roofing' }] }]) {
  return {
    id: 'resp_research_sample', object: 'response', model: RESEARCH_MODEL, service_tier: 'default', status: 'completed', error: null,
    output: [
      { id: 'ws_sample', type: 'web_search_call', status: 'completed', action: { type: 'search', query: 'Durham NC residential roofing request estimate', sources: candidates.flatMap((candidate) => candidate.sources.map((source) => ({ type: 'url', ...source }))) } },
      { id: 'msg_sample', type: 'message', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ candidates }), annotations: [] }] },
    ],
    usage: { input_tokens: 10_000, input_tokens_details: { cached_tokens: 2000 }, output_tokens: 100, output_tokens_details: { reasoning_tokens: 25 }, total_tokens: 10_100 },
  };
}
function providerResult(candidates: CandidateInput[]): ResearchProviderResult { return { candidates, usage, requestId: 'req_worker_step', responseId: 'resp_worker_step' }; }
function isConflict(error: unknown) { return error instanceof ApiError && error.status === 409; }

// Ledger tests use real SQLite transactions and independent connections, not an in-memory store substitute.
test('atomic reservation prevents concurrent calls and respects the uncommitted run budget', (t) => {
  const f = fixture(t);
  const other = f.open();
  const run = f.store.queueRun({ budgetUsd: 1, maxCandidates: 10 });
  const first = f.store.reserveCall(run.id)!;
  assert.ok(first);
  assert.equal(other.reserveCall(run.id), null);
  assert.throws(() => other.queueRun({ budgetUsd: 3, maxCandidates: 10 }), isConflict);
  assert.equal(other.snapshot().spend.reserved, 1);
  settle(other, first, [finding()]);
  assert.equal(f.store.reserveCall(run.id), null);
  const snapshot = other.snapshot();
  assert.equal(snapshot.runs[0].status, 'budget_exhausted');
  assert.equal(snapshot.spend.actual, 0.01795);
  assert.equal(snapshot.spend.reserved, 0);
  assert.equal(f.store.calls()[0].requestId, `req_${first.id}`);
  assert.deepEqual(f.store.calls()[0].usage, usage);
});

test('monthly cap checks actual cost plus the entire next-call reservation before dispatch', (t) => {
  const { store } = fixture(t);
  const highUsage = { inputTokens: 800_000, outputTokens: 6000, searchCalls: 2, costMicros: 647_000 };
  for (let index = 0; index < 115; index++) {
    const run = store.queueRun({ budgetUsd: 1, maxCandidates: 1 });
    const call = store.reserveCall(run.id)!;
    assert.ok(call);
    settle(store, call, [], [], highUsage);
  }
  assert.equal(store.snapshot().spend.actual, 74.405);
  assert.equal(store.snapshot().pilotCount, 0);
  assert.throws(() => store.queueRun({ budgetUsd: 5, maxCandidates: 10 }), isConflict);
  assert.equal(store.snapshot().spend.reserved, 0);
});

test('crash recovery quarantines unknown calls across UTC months and resolution never forgives held liability', (t) => {
  let at = new Date('2026-01-31T23:59:00.000Z');
  const f = fixture(t, () => at);
  const run = f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  const call = f.store.reserveCall(run.id)!;
  f.store.setSchedule(true);
  f.close(f.store);
  at = new Date('2026-02-01T00:01:00.000Z');
  const reopened = f.open();
  reopened.recoverInterrupted();
  assert.equal(reopened.snapshot().runs[0].status, 'needs_review');
  assert.equal(reopened.snapshot().spend.month, '2026-02');
  assert.equal(reopened.snapshot().spend.reserved, 1);
  assert.equal(reopened.calls()[0].id, call.id);
  assert.equal(reopened.calls()[0].status, 'unknown');
  assert.equal(reopened.snapshot().scheduled, false);
  assert.throws(() => reopened.resumeRun(run.id), isConflict);
  assert.throws(() => reopened.queueRun({ budgetUsd: 3, maxCandidates: 10 }), isConflict);
  assert.throws(() => reopened.setSchedule(true), isConflict);
  assert.throws(() => reopened.resolveUnknown(run.id, ''), (error: unknown) => error instanceof ApiError && error.status === 400);
  const resolved = reopened.resolveUnknown(run.id, 'Checked provider usage history and retained the full conservative allowance; no resubmission.');
  assert.equal(resolved.status, 'failed');
  assert.equal(resolved.spentUsd, 1);
  assert.equal(resolved.reservedUsd, 0);
  assert.deepEqual(reopened.snapshot().spend, { actual: 1, reserved: 0, month: '2026-02', monthlyCap: 75 });
  assert.equal(reopened.snapshot().scheduled, false);
  assert.equal(reopened.nextRun(), null);
  assert.throws(() => reopened.resumeRun(run.id), isConflict);
  assert.throws(() => reopened.resolveUnknown(run.id, 'Repeated acknowledgement'), isConflict);
  const db = new DatabaseSync(join(f.directory, 'research.sqlite'));
  try { assert.equal(db.prepare('SELECT COUNT(*) AS count FROM research_incident_resolutions WHERE run_id = ? AND allocated_micros = 1000000').get(run.id)!.count, 1); }
  finally { db.close(); }
  assert.equal(reopened.queueRun({ budgetUsd: 1, maxCandidates: 1 }).status, 'queued');
});

test('host suppression and pilot dedup ignore www, scheme and landing-page paths; rejected businesses still count', (t) => {
  const { store } = fixture(t);
  assert.equal(canonicalBusinessHost('http://WWW.Roofing-1.com/different?x=y'), 'roofing-1.com');
  assert.equal(canonicalBusinessHost('http://127.0.0.1/contact'), null);
  assert.equal(canonicalBusinessHost('http://user:password@roofing-1.com/'), null);
  let run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  settle(store, store.reserveCall(run.id)!, [finding(1), finding(2)], ['http://www.roofing-1.com/unsubscribe']);
  assert.equal(store.snapshot().pilotCount, 1);
  settle(store, store.reserveCall(run.id)!, [finding(2, 'http://www.roofing-2.com/estimate'), finding(3)]);
  assert.equal(store.snapshot().pilotCount, 2);
  const rejected = store.snapshot().candidates.find((item) => item.name === 'Evidence Roofer 2')!;
  store.reviewCandidate(rejected.id, 'rejected', 'Founder found the geography was unsuitable.');
  settle(store, store.reserveCall(run.id)!, [finding(2, 'https://roofing-2.com/other')]);
  assert.equal(store.snapshot().runs[0].status, 'completed');
  assert.equal(store.snapshot().pilotCount, 2);
  run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  for (let index = 4; index <= 10; index += 2) settle(store, store.reserveCall(run.id)!, [finding(index), finding(index + 1)]);
  assert.equal(store.snapshot().pilotCount, 10);
  assert.equal(store.snapshot().runs[0].status, 'completed');
  assert.throws(() => store.queueRun({ budgetUsd: 3, maxCandidates: 10 }), isConflict);
  assert.equal(store.candidate(rejected.id).status, 'rejected');
});

test('candidate review is final, idempotent and persists uncertainty rather than upgrading AI claims', (t) => {
  const f = fixture(t);
  const run = f.store.queueRun({ budgetUsd: 3, maxCandidates: 1 });
  settle(f.store, f.store.reserveCall(run.id)!, [finding()]);
  const candidate = f.store.snapshot().candidates[0];
  const accepted = f.store.reviewCandidate(candidate.id, 'accepted', 'I checked locality, the actual contact-page observation, and source confidence.', 'prospect_reviewed');
  assert.equal(accepted.prospectId, 'prospect_reviewed');
  assert.equal(f.store.reviewCandidate(candidate.id, 'accepted', 'A retried identical decision.', 'other-id').prospectId, 'prospect_reviewed');
  assert.throws(() => f.store.reviewCandidate(candidate.id, 'rejected', 'Changed my mind'), isConflict);
  f.close(f.store);
  const reopened = f.open();
  assert.equal(reopened.candidate(candidate.id).uncertainty, finding().uncertainty);
  assert.equal(reopened.candidate(candidate.id).status, 'accepted');
  assert.equal(reopened.snapshot().runs[0].status, 'completed');
});

test('schedule is opt-in, daily from wake time, with no catch-up and no bypass for pause or pilot limits', (t) => {
  let at = new Date('2026-01-01T12:00:00Z');
  const { store } = fixture(t, () => at);
  store.scheduleDue(true);
  assert.equal(store.snapshot().runs.length, 0);
  store.setSchedule(true);
  assert.equal(store.snapshot().nextRunAt, '2026-01-02T12:00:00.000Z');
  at = new Date('2026-01-06T15:00:00Z');
  store.scheduleDue(false);
  assert.equal(store.snapshot().runs.length, 0);
  assert.equal(store.snapshot().nextRunAt, '2026-01-07T15:00:00.000Z');
  store.scheduleDue(true);
  assert.equal(store.snapshot().runs.length, 0);
  at = new Date('2026-01-08T15:00:00Z');
  store.scheduleDue(true);
  assert.equal(store.snapshot().runs.length, 1);
  assert.equal(store.snapshot().runs[0].budgetUsd, 3);
  store.scheduleDue(true);
  assert.equal(store.snapshot().runs.length, 1);
  settle(store, store.reserveCall(store.snapshot().runs[0].id)!, []);
  at = new Date('2026-01-09T15:00:00Z');
  store.scheduleDue(true);
  assert.equal(store.snapshot().runs.length, 2);
});

test('pause settles an already submitted result but forbids another step; resume needs explicit authorization', async (t) => {
  const f = fixture(t);
  const submitted = Promise.withResolvers<void>();
  const response = Promise.withResolvers<ResearchProviderResult>();
  let calls = 0;
  const provider: ResearchProvider = { research: async () => { calls++; submitted.resolve(); return response.promise; } };
  const run = f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  const worker = new ResearchWorker({ store: f.store, getApiKey: async () => 'local-test-key', isPaused: () => false, excludedWebsites: () => [], provider });
  f.workers.push(worker);
  worker.start();
  await submitted.promise;
  assert.equal(f.store.snapshot().spend.reserved, 1);
  f.store.pauseRun(run.id);
  assert.throws(() => f.store.resumeRun(run.id), isConflict);
  response.resolve(providerResult([finding()]));
  await nextTurn();
  worker.kick();
  await nextTurn();
  assert.equal(calls, 1);
  assert.equal(f.store.snapshot().runs[0].status, 'paused');
  assert.equal(f.store.snapshot().spend.actual, usage.costMicros / 1_000_000);
  assert.equal(f.store.snapshot().pilotCount, 1);
  assert.equal(f.store.resumeRun(run.id).status, 'queued');
  // Do not kick: resume alone cannot silently dispatch outside the worker.
  assert.equal(calls, 1);
});

test('worker rechecks exclusions after an in-flight response and never auto-creates prospects', async (t) => {
  const f = fixture(t);
  const submitted = Promise.withResolvers<void>();
  const response = Promise.withResolvers<ResearchProviderResult>();
  let excluded: string[] = [];
  const worker = new ResearchWorker({ store: f.store, getApiKey: async () => 'local-test-key', isPaused: () => false, excludedWebsites: () => excluded, provider: { research: async () => { submitted.resolve(); return response.promise; } } });
  f.workers.push(worker);
  f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  worker.start();
  await submitted.promise;
  excluded = ['http://www.roofing-1.com/do-not-contact'];
  response.resolve(providerResult([finding()]));
  await nextTurn();
  assert.equal(f.store.snapshot().pilotCount, 0);
  assert.equal(f.store.snapshot().runs[0].status, 'completed');
  assert.equal(f.store.snapshot().spend.reserved, 0);
});

test('stop aborts outstanding work, retains uncertain liability and never resubmits on restart', async (t) => {
  const f = fixture(t);
  const submitted = Promise.withResolvers<void>();
  let calls = 0;
  const never = Promise.withResolvers<ResearchProviderResult>();
  const provider: ResearchProvider = { research: async () => { calls++; submitted.resolve(); return never.promise; } };
  f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  const worker = new ResearchWorker({ store: f.store, getApiKey: async () => 'local-test-key', isPaused: () => false, excludedWebsites: () => [], provider });
  f.workers.push(worker);
  worker.start();
  await submitted.promise;
  await worker.stop();
  assert.equal(f.store.snapshot().runs[0].status, 'needs_review');
  assert.equal(f.store.snapshot().spend.reserved, 1);
  worker.start();
  worker.kick();
  await nextTurn();
  assert.equal(calls, 1);
  assert.equal(f.store.calls().length, 1);
});

test('missing credentials and global pause cannot reserve or dispatch a paid request', async (t) => {
  for (const state of [{ paused: false, key: null }, { paused: true, key: 'local-test-key' }]) {
    const f = fixture(t);
    let calls = 0;
    const worker = new ResearchWorker({ store: f.store, getApiKey: async () => state.key, isPaused: () => state.paused, excludedWebsites: () => [], provider: { research: async () => { calls++; return providerResult([]); } } });
    f.workers.push(worker);
    f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
    worker.start();
    await nextTurn();
    assert.equal(calls, 0);
    assert.equal(f.store.snapshot().spend.reserved, 0);
    assert.equal(f.store.snapshot().runs[0].status, 'paused');
    await worker.stop();
  }
});

test('malformed known-usage output is charged, fails the run and disables automatic daily retries', async (t) => {
  const f = fixture(t);
  let calls = 0;
  const malformed = completedResponse();
  malformed.output[1].content![0].text = '{broken json';
  const provider: ResearchProvider = { research: async () => { calls++; return parseResearchResponse(malformed, 'req_bad_json', 2); } };
  const run = f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  f.store.setSchedule(true);
  const worker = new ResearchWorker({ store: f.store, getApiKey: async () => 'local-test-key', isPaused: () => false, excludedWebsites: () => [], provider });
  f.workers.push(worker);
  worker.start();
  await nextTurn();
  worker.kick();
  await nextTurn();
  assert.equal(calls, 1);
  assert.equal(f.store.snapshot().runs[0].status, 'failed');
  assert.equal(f.store.snapshot().scheduled, false);
  assert.equal(f.store.snapshot().pilotCount, 0);
  assert.equal(f.store.snapshot().spend.actual, 0.01795);
  assert.equal(f.store.calls()[0].requestId, 'req_bad_json');
  assert.throws(() => f.store.resumeRun(run.id), isConflict);
});

test('provider parses actual hosted sources, combines location evidence and includes token plus search costs', () => {
  const result = parseResearchResponse(completedResponse(), 'req_sources_sample', 2);
  assert.equal(result.candidates.length, 1);
  assert.match(result.candidates[0].locality, /service-area page lists Durham/u);
  assert.match(result.candidates[0].uncertainty, /may have been missed/u);
  assert.equal(result.candidates[0].sources[0].url, 'https://evidence-roofing.com/contact');
  assert.deepEqual(result.usage, usage);
  assert.equal(result.requestId, 'req_sources_sample');
});

test('invented URLs, third-party-only evidence, refusal, incomplete responses and excess candidates are rejected with usage intact', () => {
  const fabricated = completedResponse();
  const payload = JSON.parse(fabricated.output[1].content![0].text!);
  payload.candidates[0].sources[0].url = 'https://evidence-roofing.com/invented-estimate-page';
  fabricated.output[1].content![0].text = JSON.stringify(payload);
  const thirdParty = completedResponse();
  const thirdPayload = JSON.parse(thirdParty.output[1].content![0].text!);
  thirdPayload.candidates[0].website = 'https://never-opened-roofer.com/';
  thirdParty.output[1].content![0].text = JSON.stringify(thirdPayload);
  const refused = completedResponse();
  refused.output[1].content = [{ type: 'refusal', text: 'Cannot complete research.', annotations: [] }];
  const incomplete = completedResponse();
  incomplete.status = 'incomplete';
  const tooMany = completedResponse();
  const manyPayload = JSON.parse(tooMany.output[1].content![0].text!);
  manyPayload.candidates.push(...manyPayload.candidates, ...manyPayload.candidates);
  tooMany.output[1].content![0].text = JSON.stringify(manyPayload);
  for (const response of [fabricated, thirdParty, refused, incomplete, tooMany]) {
    assert.throws(() => parseResearchResponse(response, 'req_invalid_sample', 2), (error: unknown) => error instanceof ResearchProviderError && error.usage?.costMicros === usage.costMicros && error.requestId === 'req_invalid_sample');
  }
});

test('provider accepts citation annotations as provenance but never a model-invented URL list', () => {
  const response = completedResponse();
  response.output[0].action!.sources = [];
  const content = response.output[1].content![0];
  Object.assign(content, { annotations: [{ type: 'url_citation', start_index: 0, end_index: 30, url: 'https://evidence-roofing.com/contact', title: 'Business contact' }] });
  assert.equal(parseResearchResponse(response, null, 1).candidates.length, 1);
  content.annotations = [];
  assert.throws(() => parseResearchResponse(response, null, 1), ResearchProviderError);
});

test('unexpected usage records full known liability and blocks later authorization until founder resolution', (t) => {
  const { store } = fixture(t);
  const run = store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
  const call = store.reserveCall(run.id)!;
  const oversized = completedResponse();
  oversized.usage.input_tokens = 2_000_000;
  let caught: ResearchProviderError | null = null;
  try { parseResearchResponse(oversized, 'req_over_bound', 2); }
  catch (error) { assert.ok(error instanceof ResearchProviderError); caught = error; }
  assert.ok(caught?.usage);
  store.settleCall(call.id, { candidates: [], excludedWebsites: [], usage: caught.usage, requestId: caught.requestId, responseId: caught.responseId, failure: caught.message });
  assert.equal(store.snapshot().runs[0].status, 'needs_review');
  assert.equal(store.snapshot().spend.actual, 1.51045);
  assert.equal(store.snapshot().spend.reserved, 0);
  assert.throws(() => store.queueRun({ budgetUsd: 3, maxCandidates: 1 }), isConflict);
  store.resolveUnknown(run.id, 'Reviewed unexpected usage and retained all known estimated charges.');
  assert.equal(store.snapshot().spend.actual, 1.51045);
});

test('HTTP account errors retain unknown cost without leaking raw error bodies or retrying', async () => {
  let calls = 0;
  const provider = createResearchProvider({ fetchImpl: async () => {
    calls++;
    return new Response(JSON.stringify({ error: { message: 'sk-do-not-echo-private-provider-detail', type: 'insufficient_quota', code: 'insufficient_quota' } }), { status: 429, headers: { 'x-request-id': 'req_rate_limit', 'Content-Type': 'application/json' } });
  } });
  await assert.rejects(provider.research({ apiKey: 'local-test-key', excludedWebsites: [], maxCandidates: 2, signal: new AbortController().signal }), (error: unknown) => error instanceof ResearchProviderError && error.usage === null && error.requestId === 'req_rate_limit' && !error.message.includes('sk-do-not-echo'));
  assert.equal(calls, 1);
});


test('unexpected model or service tier preserves reported usage as uncertain rather than charging mini rates', async (t) => {
  for (const change of [{ model: 'gpt-other-price' }, { service_tier: 'priority' }]) {
    const f = fixture(t);
    const response = { ...completedResponse(), ...change };
    const provider: ResearchProvider = { research: async () => parseResearchResponse(response, 'req_unexpected_price', 2) };
    const run = f.store.queueRun({ budgetUsd: 3, maxCandidates: 10 });
    const worker = new ResearchWorker({ store: f.store, getApiKey: async () => 'local-test-key', isPaused: () => false, excludedWebsites: () => [], provider });
    f.workers.push(worker);
    worker.start();
    await nextTurn();
    assert.equal(f.store.snapshot().runs[0].status, 'needs_review');
    assert.equal(f.store.snapshot().spend.actual, 0);
    assert.equal(f.store.snapshot().spend.reserved, 1);
    assert.deepEqual(f.store.calls()[0].usage, usage);
    assert.equal(f.store.calls()[0].requestId, 'req_unexpected_price');
    assert.throws(() => f.store.queueRun({ budgetUsd: 1, maxCandidates: 1 }), isConflict);
    f.store.resolveUnknown(run.id, 'Investigated the unexpected provider pricing; allocated the full held allowance.');
    assert.equal(f.store.snapshot().spend.actual, 1);
    await worker.stop();
  }
});

test('candidate evidence rejects missing uncertainty and source text that cannot fit a reviewed prospect', () => {
  const noUncertainty = completedResponse();
  const empty = JSON.parse(noUncertainty.output[1].content![0].text!);
  empty.candidates[0].uncertainty = '';
  noUncertainty.output[1].content![0].text = JSON.stringify(empty);
  assert.throws(() => parseResearchResponse(noUncertainty, null, 2), ResearchProviderError);
  const tooLong = completedResponse();
  const data = JSON.parse(tooLong.output[1].content![0].text!);
  data.candidates[0].sources = [1, 2, 3].map((index) => ({ url: `https://evidence-roofing.com/${index}${'a'.repeat(730)}`, title: 'Contact' }));
  data.candidates[0].website = data.candidates[0].sources[0].url;
  tooLong.output[0].action!.sources = data.candidates[0].sources.map((source: { url: string; title: string }) => ({ type: 'url', ...source }));
  tooLong.output[1].content![0].text = JSON.stringify(data);
  assert.throws(() => parseResearchResponse(tooLong, null, 2), ResearchProviderError);
});

test('restart recovery preserves the original completed-call incident explanation and held liability', (t) => {
  const { store } = fixture(t);
  const run = store.queueRun({ budgetUsd: 1, maxCandidates: 2 });
  const call = store.reserveCall(run.id)!;
  store.markUnknown(call.id, 'The provider returned an unexpected geography. Research stopped for cost investigation.', 'req_incident', 'resp_incident', usage);
  const incident = store.snapshot().runs[0];
  store.recoverInterrupted();
  const recovered = store.snapshot().runs[0];
  assert.equal(recovered.message, incident.message);
  assert.equal(recovered.updatedAt, incident.updatedAt);
  assert.equal(recovered.status, 'needs_review');
  assert.equal(store.snapshot().spend.reserved, 1);
  assert.equal(store.calls()[0].requestId, 'req_incident');
  assert.deepEqual(store.calls()[0].usage, usage);
  assert.throws(() => store.queueRun({ budgetUsd: 1, maxCandidates: 2 }), isConflict);
});
