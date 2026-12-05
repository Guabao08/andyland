import { mkdirSync, chmodSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function acquireWorkerLock(directory: string): () => void {
  const root = resolve(directory);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const path = join(root, 'research-worker-lock.sqlite');
  const db = new DatabaseSync(path);
  chmodSync(path, 0o600);
  const token = randomUUID();
  try {
    db.exec('PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS owner(id INTEGER PRIMARY KEY CHECK(id=1), pid INTEGER NOT NULL, token TEXT NOT NULL); BEGIN IMMEDIATE;');
    const owner = db.prepare('SELECT pid FROM owner WHERE id=1').get() as { pid: number } | undefined;
    if (owner) {
      let alive = true;
      try { process.kill(owner.pid, 0); } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ESRCH') alive = false;
        else throw new Error('Cannot verify the existing research worker. Refusing to start another.');
      }
      if (alive) throw new Error('Another Oakspan worker owns this data directory. Stop it or select a different OAKSPAN_DATA_DIR.');
    }
    db.prepare('INSERT OR REPLACE INTO owner(id,pid,token) VALUES(1,?,?)').run(process.pid, token);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* Transaction may not have started. */ }
    db.close();
    throw error;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try { db.prepare('DELETE FROM owner WHERE id=1 AND token=?').run(token); }
    finally { db.close(); }
  };
}
