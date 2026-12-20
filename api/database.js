import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { initialProfile } from '../src/model.js';

// Outside both the public build and the Vite project root.
const defaultFile = fileURLToPath(new URL('../../.nexthire-data/accounts.sqlite', import.meta.url));
export function database(file = defaultFile) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`
   PRAGMA foreign_keys=ON;
   PRAGMA busy_timeout=3000;
   PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS accounts (
     id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
     workspace TEXT NOT NULL CHECK(json_valid(workspace)), revision TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS sessions (
     digest TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     expires INTEGER NOT NULL
   );
   CREATE TABLE IF NOT EXISTS nh_creations (
     id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     kind TEXT NOT NULL,prompt TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS nh_history_idx ON nh_creations(account,kind,id DESC);
   CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
 `);
  return {
    close: () => db.close(),
    create({ name, email, role }, password) {
      const data = { ...initialProfile(name), role: role?.trim() || '', experience: '', goal: '' };
      return db
        .prepare(
          'INSERT INTO accounts(email,password,workspace,revision) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id',
        )
        .get(email, password, JSON.stringify(data), randomUUID());
    },
    credentials: (email) => db.prepare('SELECT id,password FROM accounts WHERE email=?').get(email),
    start(digest, account, expires) {
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest, account, expires);
    },
    end: (digest) => db.prepare('DELETE FROM sessions WHERE digest=?').run(digest),
    current(digest) {
      const row = db
        .prepare(
          'SELECT email,workspace,revision FROM accounts JOIN sessions ON account=accounts.id WHERE digest=? AND expires>?',
        )
        .get(digest, Date.now());
      return row
        ? { email: row.email, revision: row.revision, data: JSON.parse(row.workspace) }
        : null;
    },
    record(digest, kind, prompt, content) {
      return db
        .prepare(
          'INSERT INTO nh_creations(account,kind,prompt,content,created_at) SELECT account,?,?,?,? FROM sessions WHERE digest=? AND expires>? RETURNING CAST(id AS TEXT) AS id, created_at',
        )
        .get(kind, prompt, JSON.stringify(content), new Date().toISOString(), digest, Date.now());
    },
    mentorThreads(digest, before, limit) {
      return db
        .prepare(
          `WITH threads AS (
        SELECT json_extract(content,'$.threadId') AS threadId, min(id) AS first_id, max(id) AS last_id,
               max(created_at) AS updated, count(*) AS turns
        FROM nh_creations WHERE account=(SELECT account FROM sessions WHERE digest=? AND expires>?)
          AND kind='mentor' GROUP BY threadId
      )
      SELECT CAST(last_id AS TEXT) AS id, threadId, prompt, updated, turns
      FROM threads JOIN nh_creations ON nh_creations.id=first_id
      WHERE (? IS NULL OR last_id<CAST(? AS INTEGER)) ORDER BY last_id DESC LIMIT ?`,
        )
        .all(digest, Date.now(), before ?? null, before ?? null, limit);
    },
    mentorTurns(digest, threadId, before, limit) {
      return db
        .prepare(
          `SELECT CAST(id AS TEXT) AS id, prompt, json_extract(content,'$.text') AS text, created_at
        FROM nh_creations WHERE account=(SELECT account FROM sessions WHERE digest=? AND expires>?)
          AND kind='mentor' AND json_extract(content,'$.threadId')=?
          AND (? IS NULL OR id<CAST(? AS INTEGER)) ORDER BY nh_creations.id DESC LIMIT ?`,
        )
        .all(digest, Date.now(), threadId, before ?? null, before ?? null, limit);
    },
    history(digest, kind, page, limit) {
      const filter =
        ' FROM nh_creations WHERE account=(SELECT account FROM sessions WHERE digest=? AND expires>?) AND kind=?';
      const args = [digest, Date.now(), kind];
      const { total } = db.prepare('SELECT count(*) AS total' + filter).get(...args);
      const rows = db
        .prepare(
          'SELECT id,prompt,content,created_at' + filter + ' ORDER BY id DESC LIMIT ? OFFSET ?',
        )
        .all(...args, limit, (page - 1) * limit);
      return { total, items: rows.map((row) => ({ ...row, content: JSON.parse(row.content) })) };
    },
    // Revision checks reject stale edits, even across two signed-in tabs.
    save(digest, previous, data) {
      const revision = randomUUID();
      const result = db
        .prepare(
          'UPDATE accounts SET workspace=?,revision=? WHERE revision=? AND id=(SELECT account FROM sessions WHERE digest=? AND expires>?)',
        )
        .run(JSON.stringify(data), revision, previous, digest, Date.now());
      return result.changes ? revision : null;
    },
  };
}
