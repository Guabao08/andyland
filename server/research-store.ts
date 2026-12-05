import { mkdirSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { ApiError } from './validation.js';
import { businessHost } from '../shared/business.js';
import { RESEARCH_CALL_RESERVATION_USD, RESEARCH_DEFAULT_RUN_BUDGET, RESEARCH_MONTHLY_CAP, RESEARCH_PILOT_LIMIT, type ResearchCandidate, type ResearchRun, type ResearchSnapshot, type ResearchSource } from '../shared/research.js';
import { RESEARCH_PROVIDERS, type ResearchProviderId } from '../shared/research-provider.js';

const MICROS = 1_000_000;
const RESERVATION = RESEARCH_CALL_RESERVATION_USD * MICROS;
const DAY = 24 * 60 * 60 * 1_000;
export type CandidateInput = Pick<ResearchCandidate, 'name' | 'website' | 'locality' | 'observation' | 'uncertainty' | 'sources'>;
export type ResearchUsage = { inputTokens: number; outputTokens: number; searchCalls: number; costMicros: number };
export type ReservedCall = { id: string; runId: string; maxCandidates: number };
export type CallSettlement = { usage: ResearchUsage; requestId: string | null; responseId: string | null; candidates: CandidateInput[]; excludedWebsites: string[]; failure?: string };
export type ResearchCall = { id: string; runId: string; status: 'reserved' | 'settled' | 'unknown'; requestId: string | null; responseId: string | null; usage: ResearchUsage | null; reservedUsd: number; message: string };
export interface ResearchStore {
  snapshot(): ResearchSnapshot;
  close(): void;
  queueRun(input: { budgetUsd: number; maxCandidates: number }): ResearchRun;
  pauseRun(id: string): ResearchRun;
  resumeRun(id: string): ResearchRun;
  setSchedule(enabled: boolean): void;
  reviewCandidate(id: string, decision: 'accepted' | 'rejected', notes: string, prospectId?: string): ResearchCandidate;
  candidate(id: string): ResearchCandidate;
  recoverInterrupted(): void;
  resolveUnknown(id: string, notes: string): ResearchRun;
  nextRun(): ResearchRun | null;
  reserveCall(runId: string): ReservedCall | null;
  settleCall(id: string, settlement: CallSettlement): void;
  markUnknown(id: string, message: string, requestId?: string | null, responseId?: string | null, reportedUsage?: ResearchUsage | null): void;
  pauseForControl(id: string, message: string): void;
  scheduleDue(allowed: boolean): void;
  calls(): ResearchCall[];
}

type Row = Record<string, string | number | null>;
function runFrom(row: Row): ResearchRun {
  return { id: String(row.id), provider: row.provider as ResearchProviderId, model: String(row.model), status: row.status as ResearchRun['status'], maxCandidates: Number(row.max_candidates), budgetUsd: Number(row.budget_micros) / MICROS, spentUsd: Number(row.spent_micros) / MICROS, reservedUsd: Number(row.reserved_micros) / MICROS, calls: Number(row.calls), candidateCount: Number(row.candidate_count), message: String(row.message), createdAt: String(row.created_at), updatedAt: String(row.updated_at) };
}
function candidateFrom(row: Row): ResearchCandidate {
  return { id: String(row.id), runId: String(row.run_id), name: String(row.name), website: String(row.website), locality: String(row.locality), observation: String(row.observation), uncertainty: String(row.uncertainty), sources: JSON.parse(String(row.sources)) as ResearchSource[], status: row.status as ResearchCandidate['status'], createdAt: String(row.created_at), reviewedAt: row.reviewed_at as string | null, prospectId: row.prospect_id as string | null };
}

// A business identity is its public host, not its scheme, www prefix or landing-page path.
export function canonicalBusinessHost(value: string): string | null {
  try {
    const url = new URL(value);
    const host = businessHost(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port || isIP(host.replace(/^\[|\]$/gu, '')) || !host.includes('.') || !/^[a-z0-9.-]+$/u.test(host) || host.split('.').some((label) => !label || label.startsWith('-') || label.endsWith('-')) || /\.(localhost|local|internal|test|invalid|example)$/u.test(host)) return null;
    return host;
  } catch { return null; }
}

export function openResearchStore(dataDirectory: string, options: { now?: () => Date; provider?: ResearchProviderId } = {}): ResearchStore {
  const now = options.now ?? (() => new Date());
  const provider = RESEARCH_PROVIDERS[options.provider ?? 'anthropic'];
  const directory = resolve(dataDirectory);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const filename = join(directory, 'research.sqlite');
  const db = new DatabaseSync(filename);
  chmodSync(filename, 0o600);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
  if (version > 2) { db.close(); throw new Error('This research database requires a newer Oakspan version.'); }
  db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS research_runs (
      id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('queued','running','paused','completed','budget_exhausted','failed','needs_review')),
      max_candidates INTEGER NOT NULL, budget_micros INTEGER NOT NULL, spent_micros INTEGER NOT NULL DEFAULT 0,
      reserved_micros INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, candidate_count INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS research_calls (
      id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES research_runs(id),
      status TEXT NOT NULL CHECK(status IN ('reserved','settled','unknown')), reserved_micros INTEGER NOT NULL,
      cost_micros INTEGER NOT NULL DEFAULT 0, usage TEXT, request_id TEXT, response_id TEXT,
      message TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, settled_at TEXT
    );
    CREATE TABLE IF NOT EXISTS research_candidates (
      id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES research_runs(id), host TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL, website TEXT NOT NULL, locality TEXT NOT NULL, observation TEXT NOT NULL,
      uncertainty TEXT NOT NULL, sources TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
      created_at TEXT NOT NULL, reviewed_at TEXT, prospect_id TEXT
    );
    CREATE TABLE IF NOT EXISTS research_reviews (
      id TEXT PRIMARY KEY, candidate_id TEXT NOT NULL REFERENCES research_candidates(id),
      decision TEXT NOT NULL, notes TEXT NOT NULL, prospect_id TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS research_incident_resolutions (
      id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES research_runs(id),
      notes TEXT NOT NULL, allocated_micros INTEGER NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS research_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1), scheduled INTEGER NOT NULL DEFAULT 0, next_run_at TEXT
    );
    INSERT OR IGNORE INTO research_settings(id) VALUES(1);
    COMMIT;
  `);
  if (version < 2) {
    db.exec(`
      BEGIN IMMEDIATE;
      ALTER TABLE research_runs ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai' CHECK(provider IN ('anthropic', 'openai'));
      ALTER TABLE research_runs ADD COLUMN model TEXT NOT NULL DEFAULT 'gpt-5.4-mini-2026-03-17';
      ALTER TABLE research_settings ADD COLUMN provider TEXT NOT NULL DEFAULT 'openai';
      ALTER TABLE research_settings ADD COLUMN model TEXT NOT NULL DEFAULT 'gpt-5.4-mini-2026-03-17';
      PRAGMA user_version = 2;
      COMMIT;
    `);
  }
  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function timestamp() { return now().toISOString(); }
  function run(id: string) {
    const row = db.prepare('SELECT * FROM research_runs WHERE id = ?').get(id) as Row | undefined;
    if (!row) throw new ApiError(404, 'Research run not found.');
    return runFrom(row);
  }
  function candidate(id: string) {
    const row = db.prepare('SELECT * FROM research_candidates WHERE id = ?').get(id) as Row | undefined;
    if (!row) throw new ApiError(404, 'Research candidate not found.');
    return candidateFrom(row);
  }
  function count() { return Number(db.prepare('SELECT COUNT(*) AS count FROM research_candidates').get()!.count); }
  function spend() {
    const month = timestamp().slice(0, 7);
    // Unknown liability is deliberately carried across every month boundary, never expired.
    const row = db.prepare("SELECT COALESCE(SUM(CASE WHEN status = 'settled' AND substr(settled_at, 1, 7) = ? THEN cost_micros ELSE 0 END), 0) AS actual, COALESCE(SUM(CASE WHEN status <> 'settled' THEN reserved_micros ELSE 0 END), 0) AS reserved FROM research_calls").get(month)!;
    return { actual: Number(row.actual), reserved: Number(row.reserved), month };
  }
  function active() { return db.prepare("SELECT id FROM research_runs WHERE status IN ('queued','running','paused') LIMIT 1").get(); }
  function unresolved() { return !!db.prepare("SELECT id FROM research_runs WHERE status = 'needs_review' LIMIT 1").get(); }
  function update(id: string, status: ResearchRun['status'], message: string) { db.prepare('UPDATE research_runs SET status = ?, message = ?, updated_at = ? WHERE id = ?').run(status, message, timestamp(), id); }
  function insertRun(budgetUsd: number, maxCandidates: number) {
    const id = randomUUID(), at = timestamp();
    db.prepare("INSERT INTO research_runs(id, provider, model, status, max_candidates, budget_micros, message, created_at, updated_at) VALUES(?, ?, ?, 'queued', ?, ?, ?, ?, ?)").run(id, provider.id, provider.model, maxCandidates, Math.round(budgetUsd * MICROS), `Authorized bounded ${provider.name} research; waiting for the worker.`, at, at);
    return run(id);
  }
  // A spending authorization belongs to one provider/model. Never transfer it at restart.
  transaction(() => {
    const previous = db.prepare('SELECT provider, model FROM research_settings WHERE id = 1').get()!;
    if (previous.provider === provider.id && previous.model === provider.model) return;
    db.prepare("UPDATE research_calls SET status = 'unknown', message = 'Provider selection changed after a submitted call. Investigate the original provider; its reservation stays held.' WHERE status = 'reserved'").run();
    db.prepare("UPDATE research_runs SET status = 'needs_review', message = 'A prior-provider call has uncertain cost. Investigate its original provider before authorizing more work.', updated_at = ? WHERE id IN (SELECT run_id FROM research_calls WHERE status = 'unknown')").run(timestamp());
    db.prepare("UPDATE research_runs SET status = 'failed', message = 'Provider or model changed. This authorization was closed without transfer; a new run requires founder authorization.', updated_at = ? WHERE status IN ('queued', 'running', 'paused')").run(timestamp());
    db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL, provider = ?, model = ? WHERE id = 1').run(provider.id, provider.model);
  });
  const store: ResearchStore = {
    close() { db.close(); },
    snapshot() {
      const money = spend();
      const settings = db.prepare('SELECT * FROM research_settings WHERE id = 1').get()!;
      return { runs: (db.prepare('SELECT * FROM research_runs ORDER BY created_at DESC, rowid DESC').all() as Row[]).map(runFrom), candidates: (db.prepare('SELECT * FROM research_candidates ORDER BY created_at DESC, rowid DESC').all() as Row[]).map(candidateFrom), spend: { actual: money.actual / MICROS, reserved: money.reserved / MICROS, month: money.month, monthlyCap: RESEARCH_MONTHLY_CAP }, pilotLimit: RESEARCH_PILOT_LIMIT, pilotCount: count(), scheduled: settings.scheduled === 1, nextRunAt: settings.next_run_at as string | null };
    },
    queueRun({ budgetUsd, maxCandidates }) {
      if (!Number.isFinite(budgetUsd) || budgetUsd < RESEARCH_CALL_RESERVATION_USD || budgetUsd > 5 || Math.round(budgetUsd * MICROS) !== budgetUsd * MICROS) throw new ApiError(400, 'Run budget must be $1–$5 with at most six decimal places.');
      if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > RESEARCH_PILOT_LIMIT) throw new ApiError(400, 'Choose 1–10 research candidates.');
      return transaction(() => {
        if (active()) throw new ApiError(409, 'Finish or resume the current research run first.');
        if (unresolved()) throw new ApiError(409, 'Research is locked pending founder investigation of uncertain provider costs.');
        if (count() >= RESEARCH_PILOT_LIMIT) throw new ApiError(409, 'The ten-candidate pilot is complete, including rejected candidates.');
        const money = spend();
        if (money.actual + money.reserved + RESERVATION > RESEARCH_MONTHLY_CAP * MICROS) throw new ApiError(409, 'There is not enough uncommitted monthly research budget for a provider call.');
        return insertRun(budgetUsd, maxCandidates);
      });
    },
    candidate,
    reviewCandidate(id, decision, notes, prospectId) {
      if (!['accepted', 'rejected'].includes(decision)) throw new ApiError(400, 'Choose an accepted or rejected review.');
      if (typeof notes !== 'string' || !notes.trim() || notes.length > 5000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(notes)) throw new ApiError(400, 'Founder verification notes are required (up to 5,000 characters).');
      if (decision === 'accepted' && (typeof prospectId !== 'string' || !prospectId.trim())) throw new ApiError(400, 'An accepted candidate must be linked to its reviewed prospect.');
      return transaction(() => {
        const existing = candidate(id);
        if (existing.status === decision) return existing;
        if (existing.status !== 'pending') throw new ApiError(409, 'This candidate already has a final founder decision.');
        const at = timestamp();
        db.prepare('UPDATE research_candidates SET status = ?, reviewed_at = ?, prospect_id = ? WHERE id = ?').run(decision, at, decision === 'accepted' ? prospectId! : null, id);
        db.prepare('INSERT INTO research_reviews(id, candidate_id, decision, notes, prospect_id, created_at) VALUES(?, ?, ?, ?, ?, ?)').run(randomUUID(), id, decision, notes.trim(), decision === 'accepted' ? prospectId! : null, at);
        return candidate(id);
      });
    },
    pauseRun(id) {
      return transaction(() => {
        const current = run(id);
        if (current.status === 'paused') return current;
        if (!['queued', 'running'].includes(current.status)) throw new ApiError(409, 'Only queued or running research can be paused.');
        update(id, 'paused', 'Paused. An already submitted provider call may finish and be billed; no next call will start.');
        return run(id);
      });
    },
    pauseForControl(id, message) {
      transaction(() => { if (['queued', 'running'].includes(run(id).status)) update(id, 'paused', message); });
    },
    resumeRun(id) {
      return transaction(() => {
        const current = run(id);
        if (current.provider !== provider.id || current.model !== provider.model) throw new ApiError(409, 'This run belongs to a different provider or model. Authorize a new run for the selected provider.');
        if (current.status !== 'paused') throw new ApiError(409, 'Only a paused run can resume; failed or uncertain calls are never retried.');
        if (db.prepare("SELECT id FROM research_calls WHERE run_id = ? AND status <> 'settled' LIMIT 1").get(id)) throw new ApiError(409, 'Wait for the submitted call to finish; uncertain calls require founder investigation.');
        if (unresolved()) throw new ApiError(409, 'Investigate uncertain provider costs before resuming research.');
        if (current.candidateCount >= current.maxCandidates || count() >= RESEARCH_PILOT_LIMIT) { update(id, 'completed', 'The authorized candidate limit has been reached.'); return run(id); }
        update(id, 'queued', 'Resume authorized; waiting for the worker.');
        return run(id);
      });
    },
    setSchedule(enabled) {
      if (typeof enabled !== 'boolean') throw new ApiError(400, 'Schedule enabled must be true or false.');
      transaction(() => {
        if (enabled && unresolved()) throw new ApiError(409, 'Investigate and resolve uncertain provider costs before enabling daily research.');
        const settings = db.prepare('SELECT scheduled FROM research_settings WHERE id = 1').get()!;
        if (Boolean(settings.scheduled) === enabled) return;
        db.prepare('UPDATE research_settings SET scheduled = ?, next_run_at = ? WHERE id = 1').run(enabled ? 1 : 0, enabled ? new Date(now().getTime() + DAY).toISOString() : null);
      });
    },
    recoverInterrupted() {
      transaction(() => {
        db.prepare("UPDATE research_runs SET status = 'needs_review', message = 'An interrupted provider call has unknown cost. Reservation retained; founder must investigate provider usage before more research.', updated_at = ? WHERE id IN (SELECT run_id FROM research_calls WHERE status = 'reserved')").run(timestamp());
        db.prepare("UPDATE research_calls SET status = 'unknown', message = 'The process stopped with an outstanding call. Investigate provider usage; its reservation remains held.' WHERE status = 'reserved'").run();
        if (unresolved()) db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL WHERE id = 1').run();
        db.prepare("UPDATE research_runs SET status = 'queued', message = 'Recovering explicitly authorized research with no outstanding provider call.', updated_at = ? WHERE status = 'running'").run(timestamp());
      });
    },
    resolveUnknown(id, notes) {
      if (typeof notes !== 'string' || !notes.trim() || notes.length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(notes)) throw new ApiError(400, 'Investigation notes are required (up to 1,000 characters).');
      return transaction(() => {
        const current = run(id);
        if (current.status !== 'needs_review') throw new ApiError(409, 'Only a cost incident awaiting founder review can be resolved.');
        const held = Number(db.prepare("SELECT COALESCE(SUM(reserved_micros), 0) AS held FROM research_calls WHERE run_id = ? AND status <> 'settled'").get(id)!.held);
        const at = timestamp();
        db.prepare("UPDATE research_calls SET status = 'settled', cost_micros = reserved_micros, reserved_micros = 0, settled_at = ?, message = 'Founder investigated: full held reservation conservatively allocated as cost, not a confirmed invoice.' WHERE run_id = ? AND status <> 'settled'").run(at, id);
        db.prepare('UPDATE research_runs SET spent_micros = spent_micros + ?, reserved_micros = reserved_micros - ? WHERE id = ?').run(held, held, id);
        db.prepare('INSERT INTO research_incident_resolutions(id, run_id, notes, allocated_micros, created_at) VALUES(?, ?, ?, ?, ?)').run(randomUUID(), id, notes.trim(), held, at);
        db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL WHERE id = 1').run();
        update(id, 'failed', 'Incident acknowledged; full held cost conservatively charged (not an invoice). No retry; a later run needs new authorization.');
        return run(id);
      });
    },
    nextRun() {
      const row = db.prepare("SELECT * FROM research_runs WHERE status IN ('queued','running') ORDER BY created_at, rowid LIMIT 1").get() as Row | undefined;
      return row ? runFrom(row) : null;
    },
    reserveCall(runId) {
      return transaction(() => {
        const current = run(runId);
        if (current.provider !== provider.id || current.model !== provider.model) return null;
        if (!['queued', 'running'].includes(current.status) || unresolved()) return null;
        // This is also an atomic cross-connection single-flight guard.
        if (db.prepare("SELECT id FROM research_calls WHERE status = 'reserved' LIMIT 1").get()) return null;
        const remaining = Math.min(current.maxCandidates - current.candidateCount, RESEARCH_PILOT_LIMIT - count());
        if (remaining <= 0) { update(runId, 'completed', 'The authorized candidate limit has been reached.'); return null; }
        const money = spend();
        if (Math.round((current.spentUsd + current.reservedUsd) * MICROS) + RESERVATION > Math.round(current.budgetUsd * MICROS) || money.actual + money.reserved + RESERVATION > RESEARCH_MONTHLY_CAP * MICROS) {
          update(runId, 'budget_exhausted', 'Stopped before another paid call: insufficient uncommitted run or monthly budget.');
          return null;
        }
        const id = randomUUID(), at = timestamp();
        db.prepare("INSERT INTO research_calls(id, run_id, status, reserved_micros, created_at) VALUES(?, ?, 'reserved', ?, ?)").run(id, runId, RESERVATION, at);
        db.prepare("UPDATE research_runs SET status = 'running', reserved_micros = reserved_micros + ?, calls = calls + 1, message = 'Inspecting public business websites; no outreach is possible.', updated_at = ? WHERE id = ?").run(RESERVATION, at, runId);
        return { id, runId, maxCandidates: Math.min(2, remaining) };
      });
    },
    settleCall(id, settlement) {
      transaction(() => {
        const call = db.prepare('SELECT * FROM research_calls WHERE id = ?').get(id) as Row | undefined;
        if (!call || call.status !== 'reserved') throw new Error('Only a reserved call can settle.');
        const usage = settlement.usage;
        if (![usage.inputTokens, usage.outputTokens, usage.searchCalls, usage.costMicros].every((value) => Number.isSafeInteger(value) && value >= 0)) throw new Error('Invalid known provider usage.');
        const current = run(String(call.run_id));
        const at = timestamp();
        db.prepare("UPDATE research_calls SET status = 'settled', reserved_micros = 0, cost_micros = ?, usage = ?, request_id = ?, response_id = ?, message = ?, settled_at = ? WHERE id = ?").run(usage.costMicros, JSON.stringify(usage), settlement.requestId, settlement.responseId, settlement.failure ?? '', at, id);
        db.prepare('UPDATE research_runs SET spent_micros = spent_micros + ?, reserved_micros = reserved_micros - ?, updated_at = ? WHERE id = ?').run(usage.costMicros, Number(call.reserved_micros), at, current.id);
        const inputLimit = current.provider === 'anthropic' ? 3 * 200_000 : 3 * 272_000;
        const outputLimit = current.provider === 'anthropic' ? 3 * 6000 : 6000;
        if (usage.costMicros > RESERVATION || usage.inputTokens > inputLimit || usage.outputTokens > outputLimit || usage.searchCalls > 2) {
          update(current.id, 'needs_review', 'Provider usage exceeded the conservative call bound. Known cost is recorded; further research is locked pending founder investigation.');
          db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL WHERE id = 1').run();
          return;
        }
        if (settlement.failure) {
          update(current.id, 'failed', settlement.failure);
          db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL WHERE id = 1').run();
          return;
        }
        const excluded = new Set(settlement.excludedWebsites.map(canonicalBusinessHost).filter((host): host is string => !!host));
        let inserted = 0;
        for (const item of settlement.candidates) {
          if (inserted >= 2 || current.candidateCount + inserted >= current.maxCandidates || count() >= RESEARCH_PILOT_LIMIT) break;
          const host = canonicalBusinessHost(item.website);
          if (!host || excluded.has(host)) continue;
          const changed = db.prepare('INSERT OR IGNORE INTO research_candidates(id, run_id, host, name, website, locality, observation, uncertainty, sources, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), current.id, host, item.name, item.website, item.locality, item.observation, item.uncertainty, JSON.stringify(item.sources), at);
          inserted += Number(changed.changes);
        }
        db.prepare('UPDATE research_runs SET candidate_count = candidate_count + ? WHERE id = ?').run(inserted, current.id);
        const updated = run(current.id);
        if (updated.status === 'paused') return;
        if (updated.candidateCount >= updated.maxCandidates || count() >= RESEARCH_PILOT_LIMIT) update(current.id, 'completed', 'Research candidate limit reached. All findings await founder review; no outreach was sent.');
        else if (!inserted) update(current.id, 'completed', 'No additional eligible, cited businesses were found in this step. The run stopped without inventing candidates.');
        else update(current.id, 'running', 'Cited findings saved for founder review; checking remaining authorization.');
      });
    },
    markUnknown(id, message, requestId = null, responseId = null, reportedUsage = null) {
      transaction(() => {
        const call = db.prepare('SELECT * FROM research_calls WHERE id = ?').get(id) as Row | undefined;
        if (!call || call.status !== 'reserved') return;
        db.prepare("UPDATE research_calls SET status = 'unknown', request_id = ?, response_id = ?, usage = ?, message = ? WHERE id = ?").run(requestId, responseId, reportedUsage ? JSON.stringify(reportedUsage) : null, message, id);
        update(String(call.run_id), 'needs_review', `${message} Cost is uncertain; the reservation is retained. Founder must investigate provider usage before further research.`);
        db.prepare('UPDATE research_settings SET scheduled = 0, next_run_at = NULL WHERE id = 1').run();
      });
    },
    scheduleDue(allowed) {
      transaction(() => {
        const settings = db.prepare('SELECT * FROM research_settings WHERE id = 1').get()!;
        if (settings.scheduled !== 1 || !settings.next_run_at || String(settings.next_run_at) > timestamp()) return;
        // Advance from wake time, not a missed interval: there is never a catch-up burst.
        db.prepare('UPDATE research_settings SET next_run_at = ? WHERE id = 1').run(new Date(now().getTime() + DAY).toISOString());
        if (!allowed || active() || unresolved() || count() >= RESEARCH_PILOT_LIMIT) return;
        const money = spend();
        if (money.actual + money.reserved + RESERVATION > RESEARCH_MONTHLY_CAP * MICROS) return;
        insertRun(RESEARCH_DEFAULT_RUN_BUDGET, Math.min(RESEARCH_PILOT_LIMIT, RESEARCH_PILOT_LIMIT - count()));
      });
    },
    calls() {
      return (db.prepare('SELECT * FROM research_calls ORDER BY created_at, rowid').all() as Row[]).map((row) => ({ id: String(row.id), runId: String(row.run_id), status: row.status as ResearchCall['status'], requestId: row.request_id as string | null, responseId: row.response_id as string | null, usage: row.usage ? JSON.parse(String(row.usage)) as ResearchUsage : null, reservedUsd: Number(row.reserved_micros) / MICROS, message: String(row.message) }));
    },
  };
  return store;
}
