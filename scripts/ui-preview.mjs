// Isolated UI review fixture. Never creates accounts in the user's real schema.
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import pool from '../db.js';
const schema = 'sqs_ui_' + Date.now(),
  port = 4315,
  base = `http://127.0.0.1:${port}`;
await pool.query(`CREATE SCHEMA ${schema}`);
const child = spawn(process.execPath, ['index.js'], {
  cwd: new URL('..', import.meta.url),
  env: {
    ...process.env,
    DB_SCHEMA: schema,
    PORT: String(port),
    HOST: '127.0.0.1',
    ALLOW_SETUP: 'true',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let cookie = '',
  csrf = '';
async function post(path, input) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify(input),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return { data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function act(action, input) {
  const state = await (await fetch(base + '/api/state', { headers: { Cookie: cookie } })).json();
  return (await post('/api/action', { action, input, revision: state.revision })).data.entityId;
}
async function clean() {
  if (child.exitCode === null && child.signalCode === null) {
    const end = once(child, 'exit');
    child.kill();
    await end;
  }
  if (!/^sqs_ui_[0-9]+$/.test(schema)) throw Error('Invalid fixture schema');
  await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await pool.end();
}
try {
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(base + '/healthz')).ok) break;
    } catch {}
    await delay(100);
  }
  const owner = await post('/api/auth/setup', {
    name: 'Deniz Yılmaz',
    email: 'preview@example.test',
    password: 'Local-preview-only-2026!',
  });
  cookie = owner.cookie;
  csrf = owner.data.csrf;
  const p = await act('project.save', {
    name: 'Kütüphane Sistemi',
    description: 'Ödünç alma deneyimini birlikte iyileştiriyoruz.',
  });
  const e = await act('epic.save', {
    projectId: p,
    title: 'Ödünç alma deneyimi',
    priority: 'high',
  });
  const r = await act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Öğrenci en fazla üç kitap alabilmeli',
    criteria: 'Dördüncü kitap isteğinde limit uyarısı gösterilir.',
    priority: 'high',
  });
  const r2 = await act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Kitap adına göre arama',
    criteria: 'Arama sonuçlarında eşleşen kitaplar listelenir.',
    priority: 'medium',
  });
  const r3 = await act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Kitap iade etme',
    criteria: 'Kitap aktif ödünç listesinden çıkarılır.',
    priority: 'medium',
  });
  const t = await act('test.save', {
    projectId: p,
    requirementId: r,
    title: 'Ödünç alma sınırı',
    steps: [
      {
        action: 'Dördüncü kitap için Ödünç al düğmesine bas.',
        expected: 'Limit uyarısı gösterilir.',
      },
    ],
  });
  const t2 = await act('test.save', {
    projectId: p,
    requirementId: r2,
    title: 'Kitap arama',
    steps: [{ action: 'Arama kutusuna kitap adı yaz.', expected: 'Eşleşen kitap görünür.' }],
  });
  const sp = await act('sprint.save', {
    projectId: p,
    name: 'Sprint 1',
    goal: 'Ödünç alma ve arama akışlarını doğruluyoruz.',
    start: '2026-12-11',
    end: '2026-12-25',
    state: 'active',
    requirementIds: [r, r2, r3],
  });
  for (const [testId, result] of [
    [t, 'fail'],
    [t2, 'pass'],
  ]) {
    const run = await act('run.start', { testId, sprintId: sp });
    await act('run.step', {
      id: run,
      index: 0,
      result,
      actual: result === 'fail' ? 'Limit uyarısı görüntülenmedi.' : 'Beklenen sonuç gözlendi.',
    });
    await act('run.finish', { id: run });
  }
  for (const [name, email, role] of [
    ['Ece Demir', 'qa@example.test', 'qa'],
    ['Mert Kaya', 'ba@example.test', 'ba'],
    ['Selin Aras', 'pm@example.test', 'pm'],
  ]) {
    await post('/api/users', { name, email, password: 'Local-preview-only-2026!' });
    await post('/api/members', { projectId: p, email, role });
  }
  console.log('UI fixture ready at ' + base + '; isolated schema ' + schema);
  console.log('Press Enter to stop and remove only this fixture.');
  await once(process.stdin, 'data');
  process.stdin.pause();
} finally {
  await clean();
}
