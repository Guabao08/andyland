import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

let processHandle: ChildProcess;
let directory: string;
let base: string;
let cookie = '';
let csrfToken = '';
let startupOutput = '';

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'oakspan-test-'));
  const socket = createServer();
  const portReady = Promise.withResolvers<number>();
  socket.once('error', portReady.reject);
  socket.listen(0, '127.0.0.1', () => {
    const address = socket.address();
    if (!address || typeof address === 'string') return portReady.reject(new Error('No test port'));
    socket.close(() => portReady.resolve(address.port));
  });
  const port = await portReady.promise;
  base = `http://127.0.0.1:${port}`;
  processHandle = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, OAKSPAN_RESEARCH_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', OAKSPAN_DISABLE_KEYCHAIN: '1', PORT: String(port), OAKSPAN_DATA_DIR: directory },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ready = Promise.withResolvers<void>();
  processHandle.once('error', ready.reject);
  processHandle.once('exit', () => ready.reject(new Error(startupOutput || 'Server exited before readiness')));
  for (const stream of [processHandle.stdout, processHandle.stderr]) stream?.on('data', (part) => {
    startupOutput += part.toString();
    if (startupOutput.includes('Oakspan HQ listening')) ready.resolve();
  });
  await ready.promise;
  const response = await fetch(`${base}/api/session`);
  assert.equal(response.status, 200);
  cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  csrfToken = (await response.json()).csrfToken;
});

after(async () => {
  if (processHandle && processHandle.exitCode === null) {
    const stopped = Promise.withResolvers<void>();
    processHandle.once('exit', () => stopped.resolve());
    processHandle.kill('SIGTERM');
    await stopped.promise;
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

async function mutate(path: string, body: unknown, method = 'POST') {
  return fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: base, 'X-CSRF-Token': csrfToken }, body: JSON.stringify(body) });
}

async function prospect(name: string) {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  const response = await mutate('/api/prospects', { name, website: `https://${slug}.example.com`, email: `${slug}@example.com`, evidence: 'Fictional regression record; no real business contacted.' });
  assert.equal(response.status, 201);
  return response.json();
}

test('untrusted origins and requests without CSRF cannot mutate records', async () => {
  const body = JSON.stringify({ paused: true });
  const missing = await fetch(`${base}/api/settings`, { method: 'PATCH', headers: { Cookie: cookie, Origin: base, 'Content-Type': 'application/json' }, body });
  assert.equal(missing.status, 403);
  const external = await fetch(`${base}/api/settings`, { method: 'PATCH', headers: { Cookie: cookie, Origin: 'https://attacker.example', 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' }, body });
  assert.equal(external.status, 403);
});

test('editing an approved message invalidates its approval', async () => {
  const p = await prospect('Fictional approval regression');
  const created = await mutate('/api/approvals', { prospectId: p.id, subject: 'Concept request tool', body: 'Fictional message for review, never sending.' });
  assert.equal(created.status, 201);
  const draft = await created.json();
  const approved = await mutate(`/api/approvals/${draft.id}`, { status: 'approved', version: draft.version }, 'PATCH');
  assert.equal(approved.status, 200);
  assert.equal((await approved.json()).status, 'approved');
  const changed = await mutate(`/api/approvals/${draft.id}`, { body: 'Changed commercial commitment must require fresh approval.' }, 'PATCH');
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).status, 'pending');
});

test('suppression prevents approvals and cannot be undone by stage changes', async () => {
  const p = await prospect('Fictional suppression regression');
  const response = await mutate('/api/approvals', { prospectId: p.id, subject: 'Review', body: 'Fictional review content.' });
  const draft = await response.json();
  assert.equal((await mutate(`/api/prospects/${p.id}/suppress`, {})).status, 200);
  const approved = await mutate(`/api/approvals/${draft.id}`, { status: 'approved', version: draft.version }, 'PATCH');
  assert.ok([400, 409].includes(approved.status));
  const reopened = await mutate(`/api/prospects/${p.id}`, { stage: 'reviewed' }, 'PATCH');
  assert.ok([400, 409].includes(reopened.status));
});

test('qualification cannot be asserted without all five conditions and supporting evidence', async () => {
  const p = await prospect('Fictional qualification regression');
  const insufficient = await mutate(`/api/prospects/${p.id}`, { stage: 'qualified' }, 'PATCH');
  assert.ok([400, 409].includes(insufficient.status));
  const qualification = { decisionMaker: true, problem: true, demoInterest: true, paidInterest: true, priceAcknowledged: true };
  const missingEvidence = await mutate(`/api/prospects/${p.id}`, { stage: 'qualified', qualification }, 'PATCH');
  assert.ok([400, 409].includes(missingEvidence.status));
  const qualified = await mutate(`/api/prospects/${p.id}`, { stage: 'qualified', qualification, qualificationEvidence: 'Fictional transcript: owner confirms request problem, asks for demo, acknowledges $750/$149 and a paid discussion.' }, 'PATCH');
  assert.equal(qualified.status, 200);
  assert.equal((await qualified.json()).stage, 'qualified');
});

test('stale review cannot approve content changed by another tab', async () => {
  const p = await prospect('Fictional concurrent review');
  const created = await mutate('/api/approvals', { prospectId: p.id, subject: 'Original', body: 'Content the founder reviewed.' });
  const reviewed = await created.json();
  const changed = await mutate(`/api/approvals/${reviewed.id}`, { body: 'Unseen replacement content.', version: reviewed.version }, 'PATCH');
  assert.equal(changed.status, 200);
  const stale = await mutate(`/api/approvals/${reviewed.id}`, { status: 'approved', version: reviewed.version }, 'PATCH');
  assert.equal(stale.status, 409);
  const current = await changed.json();
  const fresh = await mutate(`/api/approvals/${reviewed.id}`, { status: 'approved', version: current.version }, 'PATCH');
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).body, 'Unseen replacement content.');
});

test('a researched prospect can gain a sourced contact without recreation or suppression bypass', async () => {
  const response = await mutate('/api/prospects', { name: 'Fictional contact research', website: 'https://contact-research.example.com', email: '', evidence: 'Fictional source record.' });
  assert.equal(response.status, 201);
  const p = await response.json();
  const missingSource = await mutate(`/api/prospects/${p.id}`, { email: 'contact-research@example.com' }, 'PATCH');
  assert.equal(missingSource.status, 400);
  const contact = await mutate(`/api/prospects/${p.id}`, { email: 'contact-research@example.com', emailSource: 'https://contact-research.example.com/contact, fictional source' }, 'PATCH');
  assert.equal(contact.status, 200);
  assert.equal((await contact.json()).email, 'contact-research@example.com');
  assert.equal((await mutate('/api/approvals', { prospectId: p.id, subject: 'Sourced draft', body: 'Fictional draft, never sent.' })).status, 201);
  await mutate(`/api/prospects/${p.id}/suppress`, {});
  const changed = await mutate(`/api/prospects/${p.id}`, { email: 'replacement@example.com', emailSource: 'Fictional source' }, 'PATCH');
  assert.equal(changed.status, 409);
});

test('research cannot be authorized without a local credential or bypass its bounded budget', async () => {
  const research = await fetch(`${base}/api/research`);
  assert.equal(research.status, 200);
  const providerStatus = (await research.json()).provider;
  assert.equal(providerStatus.configured, false);
  assert.equal(providerStatus.id, 'anthropic');
  assert.equal(providerStatus.model, 'claude-haiku-4-5-20251001');
  const noCredential = await mutate('/api/research/runs', { budgetUsd: 3, maxCandidates: 10 });
  assert.equal(noCredential.status, 409);
  assert.match((await noCredential.json()).error, /API key/u);
  const schedule = await mutate('/api/research/schedule', { enabled: true }, 'PATCH');
  assert.equal(schedule.status, 409);
  for (const budgetUsd of [0, -1, 5.01, '3']) {
    assert.equal((await mutate('/api/research/runs', { budgetUsd, maxCandidates: 10 })).status, 400);
  }
  const unchanged = await (await fetch(`${base}/api/research`)).json();
  assert.deepEqual(unchanged.runs, []);
  assert.equal(unchanged.scheduled, false);
});
