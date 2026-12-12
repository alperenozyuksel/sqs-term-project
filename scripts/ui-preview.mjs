// Isolated UI review fixture. Never creates accounts in the user's real schema.
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const schema = 'sqs_ui_' + Date.now(),
  port = 4315,
  base = `http://127.0.0.1:${port}`;
process.env.DB_SCHEMA = schema;
process.env.ALLOW_SETUP = 'true';
const { default: pool } = await import('../db.js');
const { initialize, getState, mutate } = await import('../store.mjs');
const { setup, createUser, saveMember } = await import('../auth.mjs');
let child;
await pool.query(`CREATE SCHEMA ${schema}`);
async function clean() {
  if (child?.pid && child.exitCode === null && child.signalCode === null) {
    const end = once(child, 'exit');
    child.kill();
    await end;
  }
  if (!/^sqs_ui_[0-9]+$/.test(schema)) throw Error('Invalid fixture schema');
  await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await pool.end();
}
try {
  const {
    rows: [context],
  } = await pool.query('SELECT current_schema() AS name');
  if (context.name !== schema) throw Error('Unexpected preview schema');
  await initialize();
  const owner = await setup(
    {
      name: 'Deniz Yılmaz',
      email: 'preview@example.test',
      password: 'Local-preview-only-2026!',
    },
    '127.0.0.1',
  );
  async function act(action, input) {
    const { revision } = await getState(owner);
    return (await mutate(action, input, revision, owner)).entityId;
  }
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
    await createUser(owner, { name, email, password: 'Local-preview-only-2026!' });
    await saveMember(owner, { projectId: p, email, role });
  }
  child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      DB_SCHEMA: schema,
      PORT: String(port),
      HOST: '127.0.0.1',
      ALLOW_SETUP: 'false',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [message] = await Promise.race([
    once(child.stdout, 'data', { signal: AbortSignal.timeout(15000) }),
    once(child, 'exit').then(() => {
      throw Error('Preview server exited during startup');
    }),
  ]);
  if (!String(message).includes('TestDesk:')) throw Error('Unexpected preview startup message');
  console.log('UI fixture ready at ' + base + '; isolated schema ' + schema);
  console.log('Press Enter to stop and remove only this fixture.');
  await once(process.stdin, 'data');
  process.stdin.pause();
} finally {
  await clean();
}
