import { mkdirSync, chmodSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ApiError, type Qualification } from './validation.js';

export interface Prospect {
  id: string; name: string; website: string; email: string; evidence: string; stage: string;
  createdAt: string; qualification: Qualification | null; qualificationEvidence: string;
}
export interface Approval {
  id: string; prospectId: string; subject: string; body: string; status: string; createdAt: string; version: number;
}
export interface DemoRequest {
  id: string; name: string; email: string; address: string; project: string;
  timing: string; phone: string; status: string; createdAt: string;
}
export interface Settings { paused: boolean; aiCap: number; totalCap: number }
export interface AgencyEvent { id: string; kind: string; message: string; createdAt: string }
export interface AgencyState {
  prospects: Prospect[]; approvals: Approval[]; requests: DemoRequest[]; events: AgencyEvent[];
  settings: Settings; spend: { actual: number; reserved: number };
  readiness: { id: string; label: string; ready: boolean }[];
}
export interface Store {
  close(): void;
  state(): AgencyState;
  createProspect(input: { name: string; website: string; email: string; evidence: string }): Prospect;
  addContact(id: string, email: string, source: string): Prospect;
  changeStage(id: string, stage: string, qualification?: Qualification, evidence?: string): Prospect;
  suppress(id: string): Prospect;
  createApproval(input: { prospectId: string; subject: string; body: string }): Approval;
  editApproval(id: string, input: { subject?: string; body?: string; status?: 'approved' | 'rejected'; version?: number }): Approval;
  setPaused(paused: boolean): Settings;
  createRequest(input: { name: string; email: string; address: string; project: string; timing: string; phone: string }): DemoRequest;
  changeRequestStatus(id: string, status: string): DemoRequest;
}

interface ProspectRow {
  id: string; name: string; website: string; email: string; evidence: string;
  stage: string; created_at: string; qualification: string; qualification_evidence: string;
}
interface ApprovalRow {
  id: string; prospect_id: string; subject: string; body: string;
  status: string; created_at: string; version: number;
}
interface RequestRow {
  id: string; name: string; email: string; address: string; project: string;
  timing: string; phone: string; status: string; created_at: string;
}

export const readiness = [
  { id: 'sender', label: 'Compatible sending provider', ready: false },
  { id: 'domain', label: 'Authenticated sending domain', ready: false },
  { id: 'postal', label: 'Valid physical postal address', ready: false },
  { id: 'contract', label: 'Founder-approved client contract', ready: false },
  { id: 'payment', label: 'Payment collection configured', ready: false },
  { id: 'hosting', label: 'Independent production hosting', ready: false },
];

function mapProspect(row: ProspectRow) {
  return { id: row.id, name: row.name, website: row.website, email: row.email,
    evidence: row.evidence, stage: row.stage, createdAt: row.created_at,
    qualification: JSON.parse(row.qualification) as Qualification | null,
    qualificationEvidence: row.qualification_evidence };
}
function mapApproval(row: ApprovalRow) {
  return { id: row.id, prospectId: row.prospect_id, subject: row.subject, body: row.body,
    status: row.status, createdAt: row.created_at, version: row.version };
}
function mapRequest(row: RequestRow) {
  return { id: row.id, name: row.name, email: row.email, address: row.address,
    project: row.project, timing: row.timing, phone: row.phone, status: row.status, createdAt: row.created_at };
}

export function openStore(dataDirectory = process.env.OAKSPAN_DATA_DIR || resolve('data')): Store {
  const directory = resolve(dataDirectory);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const filename = join(directory, 'oakspan.sqlite');
  const db = new DatabaseSync(filename);
  chmodSync(filename, 0o600);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const versionRow = db.prepare('PRAGMA user_version').get();
  if (!versionRow || typeof versionRow.user_version !== 'number') throw new Error('Cannot read SQLite schema version.');
  const version = versionRow.user_version;
  if (version > 1) {
    db.close();
    throw new Error('This database was created by a newer Oakspan version.');
  }
  db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS prospects (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, website TEXT NOT NULL COLLATE NOCASE UNIQUE,
      email TEXT NOT NULL COLLATE NOCASE, evidence TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('discovered','reviewed','qualified','booked','won','lost','suppressed')),
      qualification TEXT NOT NULL DEFAULT 'null', qualification_evidence TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS prospects_unique_email ON prospects(email) WHERE email <> '';
    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY, prospect_id TEXT NOT NULL REFERENCES prospects(id),
      subject TEXT NOT NULL, body TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),
      version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS approval_versions (
      approval_id TEXT NOT NULL REFERENCES approvals(id), version INTEGER NOT NULL,
      recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL,
      PRIMARY KEY(approval_id, version)
    );
    CREATE TABLE IF NOT EXISTS approval_decisions (
      id TEXT PRIMARY KEY, approval_id TEXT NOT NULL, version INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('approved','rejected')), created_at TEXT NOT NULL,
      FOREIGN KEY(approval_id, version) REFERENCES approval_versions(approval_id, version)
    );
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL,
      project TEXT NOT NULL, timing TEXT NOT NULL, phone TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('new','contacted','closed')), created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK(id = 1), paused INTEGER NOT NULL CHECK(paused IN (0,1)),
      ai_cap INTEGER NOT NULL DEFAULT 75 CHECK(ai_cap = 75),
      total_cap INTEGER NOT NULL DEFAULT 250 CHECK(total_cap = 250)
    );
    INSERT OR IGNORE INTO settings(id, paused) VALUES(1, 0);
    CREATE TABLE IF NOT EXISTS events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL
    );
    PRAGMA user_version = 1;
    COMMIT;
  `);

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function event(kind: string, message: string) {
    db.prepare('INSERT INTO events(id, kind, message, created_at) VALUES(?, ?, ?, ?)')
      .run(randomUUID(), kind, message, new Date().toISOString());
    db.prepare('DELETE FROM events WHERE sequence <= (SELECT COALESCE(MAX(sequence), 0) - 200 FROM events)').run();
  }
  function prospect(id: string) {
    const row = db.prepare('SELECT * FROM prospects WHERE id = ?').get(id) as unknown as ProspectRow | undefined;
    if (!row) throw new ApiError(404, 'Prospect not found.');
    return row;
  }
  function approval(id: string) {
    const row = db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as unknown as ApprovalRow | undefined;
    if (!row) throw new ApiError(404, 'Draft not found.');
    return row;
  }
  function request(id: string) {
    const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(id) as unknown as RequestRow | undefined;
    if (!row) throw new ApiError(404, 'Demo request not found.');
    return row;
  }
  function settings() {
    const row = db.prepare('SELECT * FROM settings WHERE id = 1').get() as { paused: number; ai_cap: number; total_cap: number };
    return { paused: row.paused === 1, aiCap: row.ai_cap, totalCap: row.total_cap };
  }
  function suppress(id: string) {
    const row = prospect(id);
    if (row.stage !== 'suppressed') {
      db.prepare("UPDATE prospects SET stage = 'suppressed' WHERE id = ?").run(id);
      const drafts = db.prepare("SELECT * FROM approvals WHERE prospect_id = ? AND status IN ('pending', 'approved')")
        .all(id) as unknown as ApprovalRow[];
      for (const draft of drafts) {
        db.prepare("INSERT INTO approval_decisions(id, approval_id, version, status, created_at) VALUES(?, ?, ?, 'rejected', ?)")
          .run(randomUUID(), draft.id, draft.version, new Date().toISOString());
      }
      db.prepare("UPDATE approvals SET status = 'rejected' WHERE prospect_id = ? AND status IN ('pending', 'approved')").run(id);
      event('suppression', `${row.name} permanently suppressed; ${drafts.length} draft(s) invalidated. No messages sent.`);
    }
    return mapProspect(prospect(id));
  }

  return {
    close: () => db.close(),
    state() {
      return transaction(() => ({
        prospects: (db.prepare('SELECT * FROM prospects ORDER BY created_at DESC, rowid DESC').all() as unknown as ProspectRow[]).map(mapProspect),
        approvals: (db.prepare('SELECT * FROM approvals ORDER BY created_at DESC, rowid DESC').all() as unknown as ApprovalRow[]).map(mapApproval),
        events: db.prepare('SELECT id, kind, message, created_at AS createdAt FROM events ORDER BY sequence DESC LIMIT 200').all() as unknown as AgencyEvent[],
        requests: (db.prepare('SELECT * FROM requests ORDER BY created_at DESC, rowid DESC').all() as unknown as RequestRow[]).map(mapRequest),
        settings: settings(), spend: { actual: 0, reserved: 0 }, readiness,
      }));
    },
    createProspect(input: { name: string; website: string; email: string; evidence: string }) {
      return transaction(() => {
        const duplicate = db.prepare("SELECT stage FROM prospects WHERE website = ? COLLATE NOCASE OR (? <> '' AND email = ? COLLATE NOCASE)")
          .get(input.website, input.email, input.email) as { stage: string } | undefined;
        if (duplicate) throw new ApiError(409, duplicate.stage === 'suppressed' ? 'This business or address is permanently suppressed.' : 'A prospect with this website or email already exists.');
        const id = randomUUID();
        db.prepare("INSERT INTO prospects(id, name, website, email, evidence, stage, created_at) VALUES(?, ?, ?, ?, ?, 'discovered', ?)")
          .run(id, input.name, input.website, input.email, input.evidence, new Date().toISOString());
        event('prospect', `Prospect recorded: ${input.name}. Evidence supplied by founder.`);
        return mapProspect(prospect(id));
      });
    },
    addContact(id: string, email: string, source: string) {
      return transaction(() => {
        const row = prospect(id);
        if (row.stage === 'suppressed') throw new ApiError(409, 'Suppressed prospects cannot receive contact changes.');
        if (row.email) throw new ApiError(409, 'A recipient is already recorded. Existing recipients cannot be replaced.');
        const duplicate = db.prepare('SELECT id FROM prospects WHERE email = ? COLLATE NOCASE').get(email);
        if (duplicate) throw new ApiError(409, 'This address is already recorded or suppressed.');
        db.prepare('UPDATE prospects SET email = ?, evidence = ? WHERE id = ?')
          .run(email, `${row.evidence}\n\nContact source: ${source}`, id);
        event('prospect', `Sourced business email added for ${row.name}. No external action taken.`);
        return mapProspect(prospect(id));
      });
    },
    changeStage(id: string, stage: string, qualification?: Qualification, evidence?: string) {
      return transaction(() => {
        const row = prospect(id);
        if (row.stage === 'suppressed' && stage !== 'suppressed') throw new ApiError(409, 'Suppression is permanent.');
        if (stage === 'suppressed') return suppress(id);
        const storedQualification = qualification ? JSON.stringify(qualification) : row.qualification;
        const storedEvidence = evidence ?? row.qualification_evidence;
        if (row.stage !== stage || row.qualification !== storedQualification || row.qualification_evidence !== storedEvidence) {
          db.prepare('UPDATE prospects SET stage = ?, qualification = ?, qualification_evidence = ? WHERE id = ?')
            .run(stage, storedQualification, storedEvidence, id);
          event('pipeline', `${row.name}: ${row.stage} → ${stage}${qualification ? '; qualification evidence recorded' : ''}.`);
        }
        return mapProspect(prospect(id));
      });
    },
    suppress(id: string) { return transaction(() => suppress(id)); },
    createApproval(input: { prospectId: string; subject: string; body: string }) {
      return transaction(() => {
        const row = prospect(input.prospectId);
        if (row.stage === 'suppressed') throw new ApiError(409, 'Suppressed prospects cannot receive drafts.');
        if (!row.email) throw new ApiError(409, 'A recorded contact email is required before drafting outreach.');
        const id = randomUUID();
        const now = new Date().toISOString();
        db.prepare("INSERT INTO approvals(id, prospect_id, subject, body, status, created_at) VALUES(?, ?, ?, ?, 'pending', ?)")
          .run(id, row.id, input.subject, input.body, now);
        db.prepare('INSERT INTO approval_versions(approval_id, version, recipient, subject, body, created_at) VALUES(?, 1, ?, ?, ?, ?)')
          .run(id, row.email, input.subject, input.body, now);
        event('draft', `Outreach draft created for ${row.name}; awaiting founder review. Nothing sent.`);
        return mapApproval(approval(id));
      });
    },
    editApproval(id: string, input: { subject?: string; body?: string; status?: 'approved' | 'rejected'; version?: number }) {
      return transaction(() => {
        const row = approval(id);
        const recipient = prospect(row.prospect_id);
        if (recipient.stage === 'suppressed') throw new ApiError(409, 'Drafts for suppressed prospects are locked.');
        if (input.version !== undefined && input.version !== row.version) throw new ApiError(409, 'This draft changed since you reviewed it. Reload and review the latest version.');
        if (input.status && input.version === undefined) throw new ApiError(400, 'The reviewed draft version is required.');
        if (input.status) {
          if (input.status === 'approved' && row.status !== 'pending') throw new ApiError(409, 'Only a pending draft can be approved. Edit it to request a new review.');
          if (row.status === input.status) return mapApproval(row);
          db.prepare('INSERT INTO approval_decisions(id, approval_id, version, status, created_at) VALUES(?, ?, ?, ?, ?)')
            .run(randomUUID(), id, row.version, input.status, new Date().toISOString());
          db.prepare('UPDATE approvals SET status = ? WHERE id = ?').run(input.status, id);
          event('approval', `Draft v${row.version} for ${recipient.name} ${input.status} by founder. ${input.status === 'approved' ? 'Reviewed only; not sent.' : 'Nothing sent.'}`);
        } else {
          const subject = input.subject ?? row.subject;
          const body = input.body ?? row.body;
          const version = row.version + 1;
          db.prepare("UPDATE approvals SET subject = ?, body = ?, version = ?, status = 'pending' WHERE id = ?")
            .run(subject, body, version, id);
          db.prepare('INSERT INTO approval_versions(approval_id, version, recipient, subject, body, created_at) VALUES(?, ?, ?, ?, ?, ?)')
            .run(id, version, recipient.email, subject, body, new Date().toISOString());
          event('draft', `Draft for ${recipient.name} edited to v${version}; previous approval invalidated. Nothing sent.`);
        }
        return mapApproval(approval(id));
      });
    },
    setPaused(paused: boolean) {
      return transaction(() => {
        if (settings().paused !== paused) {
          db.prepare('UPDATE settings SET paused = ? WHERE id = 1').run(paused ? 1 : 0);
          event('operations', paused ? 'Agency automation paused by founder. Manual review remains available; already submitted research may finish and be billed.' : 'Agency pause cleared by founder. Authorized research may continue; outreach remains disabled.');
        }
        return settings();
      });
    },
    createRequest(input: { name: string; email: string; address: string; project: string; timing: string; phone: string }) {
      return transaction(() => {
        const id = randomUUID();
        db.prepare("INSERT INTO requests(id, name, email, address, project, timing, phone, status, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, 'new', ?)")
          .run(id, input.name, input.email, input.address, input.project, input.timing, input.phone, new Date().toISOString());
        event('demo', 'Fictional demo request stored locally. Notification provider not configured; no email sent.');
        return mapRequest(request(id));
      });
    },
    changeRequestStatus(id: string, status: string) {
      return transaction(() => {
        const row = request(id);
        if (row.status !== status) {
          db.prepare('UPDATE requests SET status = ? WHERE id = ?').run(status, id);
          event('demo', `Fictional demo request status changed: ${row.status} → ${status}. No notification sent.`);
        }
        return mapRequest(request(id));
      });
    },
  };
}
