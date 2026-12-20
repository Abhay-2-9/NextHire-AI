import { neon } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import { initialProfile } from '../src/model.js';

export function postgres(url, client = neon(url)) {
  const query = (text, args = []) => client.query(text, args);
  let ready;
  async function init() {
    await query(`CREATE TABLE IF NOT EXISTS nh_workspaces(
       clerk_id TEXT PRIMARY KEY, workspace JSONB NOT NULL, revision UUID NOT NULL,
       updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await query(`CREATE TABLE IF NOT EXISTS nh_creations(
       id BIGSERIAL PRIMARY KEY, clerk_id TEXT NOT NULL REFERENCES nh_workspaces(clerk_id) ON DELETE CASCADE,
       kind TEXT NOT NULL, prompt TEXT NOT NULL, content JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await query('CREATE INDEX IF NOT EXISTS nh_history_idx ON nh_creations(clerk_id,kind,id DESC)');
  }
  return {
    close() {},
    async current(id, includeData = true) {
      if (!id) return null;
      ready ??= init().catch((error) => {
        ready = null;
        throw error;
      });
      await ready;
      const [row] = await query(
        includeData
          ? 'SELECT workspace AS data, revision FROM nh_workspaces WHERE clerk_id=$1'
          : 'SELECT revision FROM nh_workspaces WHERE clerk_id=$1',
        [id],
      );
      return row || null;
    },
    async create(id, name) {
      const data = { ...initialProfile(name), experience: '', goal: '' };
      await query(
        'INSERT INTO nh_workspaces(clerk_id,workspace,revision) VALUES ($1,$2::jsonb,$3) ON CONFLICT DO NOTHING',
        [id, JSON.stringify(data), randomUUID()],
      );
      return this.current(id);
    },
    async save(id, previous, patch) {
      const [row] = await query(
        'UPDATE nh_workspaces SET workspace=workspace || $3::jsonb, revision=$4, updated_at=now() WHERE clerk_id=$1 AND revision=$2 RETURNING revision',
        [id, previous, JSON.stringify(patch), randomUUID()],
      );
      return row?.revision;
    },
    async record(id, kind, prompt, content) {
      const [saved] = await query(
        'INSERT INTO nh_creations(clerk_id,kind,prompt,content) VALUES ($1,$2,$3,$4::jsonb) RETURNING id::text,created_at',
        [id, kind, prompt, JSON.stringify(content)],
      );
      return saved;
    },
    mentorThreads(id, before, limit) {
      return query(
        `WITH threads AS (
           SELECT content->>'threadId' AS thread, min(id) AS first_id, max(id) AS last_id,
                  max(created_at) AS updated, count(*)::int AS turns
           FROM nh_creations WHERE clerk_id=$1 AND kind='mentor' GROUP BY content->>'threadId'
         )
         SELECT last_id::text AS id, thread AS "threadId", prompt, updated, turns
         FROM threads JOIN nh_creations ON nh_creations.id=first_id
         WHERE ($2::bigint IS NULL OR last_id<$2) ORDER BY last_id DESC LIMIT $3`,
        [id, before ?? null, limit],
      );
    },
    mentorTurns(id, threadId, before, limit) {
      return query(
        `SELECT id::text AS id, prompt, content->>'text' AS text, created_at
         FROM nh_creations WHERE clerk_id=$1 AND kind='mentor' AND content->>'threadId'=$2
           AND ($3::bigint IS NULL OR id<$3) ORDER BY nh_creations.id DESC LIMIT $4`,
        [id, threadId, before ?? null, limit],
      );
    },
    async history(id, kind, page, limit) {
      const args = [id, kind];
      const [count] = await query(
        'SELECT count(*)::int AS total FROM nh_creations WHERE clerk_id=$1 AND kind=$2',
        args,
      );
      const items = await query(
        'SELECT id::text, prompt, content, created_at FROM nh_creations WHERE clerk_id=$1 AND kind=$2 ORDER BY nh_creations.id DESC LIMIT $3 OFFSET $4',
        [...args, limit, (page - 1) * limit],
      );
      return { items, total: count.total };
    },
  };
}
