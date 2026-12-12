import { randomUUID } from 'node:crypto';
import pool from './db.js';
import { permissions, transaction } from './auth.mjs';

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const limit = 5 * 1024 * 1024;
const formats = {
  png: ['image/png', '89504e470d0a1a0a'],
  jpg: ['image/jpeg', 'ffd8ff'],
  jpeg: ['image/jpeg', 'ffd8ff'],
  pdf: ['application/pdf', '255044462d'],
  txt: ['text/plain', ''],
};
export async function evidenceSchema(c) {
  await c.query(`CREATE TABLE IF NOT EXISTS run_evidence(
 id UUID PRIMARY KEY,run_id UUID NOT NULL REFERENCES test_runs(id),step INTEGER NOT NULL CHECK(step>=0),
 name TEXT NOT NULL,mime TEXT NOT NULL,bytes BYTEA NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 5242880),
 author UUID NOT NULL REFERENCES app_users(id),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 CREATE INDEX IF NOT EXISTS run_evidence_step ON run_evidence(run_id,step)`);
}
export async function listEvidence(c, ids) {
  return (
    await c.query(
      `SELECT id,run_id AS "runId",step,name,mime,octet_length(bytes) AS size FROM run_evidence WHERE run_id=ANY($1::uuid[]) ORDER BY created_at`,
      [ids],
    )
  ).rows;
}
function uuid(id) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) fail(404, 'Kayıt bulunamadı.');
  return id;
}
export async function uploadEvidence(req, params, user) {
  const runId = uuid(params.get('run')),
    name = params.get('name') || '',
    index = params.get('step');
  if (!/^\d{1,2}$/.test(index) || !name || name.length > 140 || /[\x00-\x1f\x7f/\\]/.test(name))
    fail(422, 'Adım veya dosya adı geçersiz.');
  const step = Number(index),
    ext = name.toLowerCase().match(/\.(png|jpe?g|pdf|txt)$/)?.[1];
  if (!ext || req.headers['content-type']?.split(';')[0] !== formats[ext][0])
    fail(415, 'PNG, JPEG, PDF veya TXT dosyası seçin.');
  const [mime, signature] = formats[ext];
  const chunks = [];
  let size = 0;
  if (Number(req.headers['content-length']) > limit) fail(413, 'Dosya 5 MB sınırını aşıyor.');
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, 'Dosya 5 MB sınırını aşıyor.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (!size || !bytes.subarray(0, 8).toString('hex').startsWith(signature))
    fail(415, 'Dosyanın içeriği türüyle uyuşmuyor.');
  if (ext === 'txt') {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (bytes.includes(0)) throw Error();
    } catch {
      fail(415, 'UTF-8 metin dosyası seçin.');
    }
  }
  return transaction(async (c) => {
    const {
      rows: [row],
    } = await c.query(
      'SELECT r.snapshot,p.archived FROM test_runs r JOIN projects p ON p.id=r.project_id WHERE r.id=$1',
      [runId],
    );
    const run = row?.snapshot;
    if (!run || !['qa', 'admin'].includes(await permissions(c, user, run.projectId)))
      fail(403, 'Kanıt ekleme yetkiniz yok.');
    if (row.archived || run.state !== 'running' || !run.steps[step])
      fail(422, 'Yalnızca açık bir çalıştırmanın adımına kanıt eklenebilir.');
    if (
      (await c.query('SELECT 1 FROM run_evidence WHERE run_id=$1 AND step=$2', [runId, step]))
        .rowCount >= 3
    )
      fail(422, 'Her adıma en fazla 3 dosya eklenebilir.');
    const id = randomUUID();
    await c.query(
      'INSERT INTO run_evidence(id,run_id,step,name,mime,bytes,author) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [id, runId, step, name, mime, bytes, user.id],
    );
    await c.query(
      "INSERT INTO activity_events(id,project_id,action,message) VALUES($1,$2,'run.evidence',$3)",
      [
        randomUUID(),
        run.projectId,
        `${user.name} · #${run.number}, adım ${step + 1} için kanıt ekledi.`,
      ],
    );
    const {
      rows: [meta],
    } = await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1 RETURNING revision');
    return { revision: meta.revision, file: { id, runId, step, name, mime, size } };
  });
}
export async function downloadEvidence(id, user) {
  const {
    rows: [file],
  } = await pool.query(
    `SELECT e.name,e.mime,e.bytes FROM run_evidence e JOIN test_runs r ON r.id=e.run_id JOIN app_users u ON u.id=$2 AND u.active WHERE e.id=$1 AND (u.is_admin OR EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=r.project_id AND m.user_id=u.id))`,
    [uuid(id), user.id],
  );
  if (!file) fail(404, 'Dosya bulunamadı.');
  return file;
}
