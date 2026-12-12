import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
import pool from '../db.js';
import { emptyState, applyAction, runStatus } from '../domain.mjs';
import { hashPassword } from '../auth.mjs';
import { persistChanges } from '../store.mjs';

const title = 'Üniversite Kütüphane Otomasyon Sistemi · Demo';
const accounts = [
  ['Ahmet', 'pm'],
  ['Ayşe', 'ba'],
  ['Mehmet', 'qa'],
  ['Zeynep', 'qa'],
].map(([name, role], i) => ({
  id: randomUUID(),
  name,
  role,
  email: ['ahmet', 'ayse', 'mehmet', 'zeynep'][i] + '@kutuphane.example.test',
  password: randomBytes(18).toString('base64url'),
}));
const file = join(homedir(), 'Documents', 'SQS-Kutuphane-Demo-Hesaplari.txt');
let state = emptyState();
function act(action, input, actor = 'Ahmet') {
  const out = applyAction(state, action, input);
  state = out.state;
  const e = state.events.at(-1);
  e.message = '[Demo] ' + actor + ' · ' + e.message;
  return out.entityId;
}
const projectId = act(
  'project.save',
  {
    name: title,
    description:
      'Eğitim amaçlı örnek proje. Test sonuçları ve tarihler kurgusaldır. TC-27 geçmişinde kitap sınırı hatasının üç denemesini karşılaştırabilirsiniz.',
  },
  'Demo kurulumu',
);
let epicId, requirementId, priority;
for (const line of readFileSync(new URL('./library-demo.txt', import.meta.url), 'utf8')
  .trim()
  .split(/\r?\n/)) {
  const [label, condition, action, expected, check] = line.split('|');
  if (label.startsWith('#')) {
    priority = ['high', 'high', 'medium', 'high', 'high', 'medium', 'high', 'medium', 'low'][
      state.epics.length
    ];
    epicId = act('epic.save', { projectId, title: label.slice(1), priority });
  } else if (label.startsWith('@')) {
    requirementId = act(
      'requirement.save',
      { projectId, epicId, title: label.slice(1), criteria: condition, priority },
      'Ayşe',
    );
  } else {
    const n = state.tests.length + 1;
    const steps = [
      { action: 'Ön koşulu kontrol et. ' + condition + '.', expected: condition + '.' },
      { action, expected },
      { action: 'Son durumu doğrula. ' + check + '.', expected: check + '.' },
    ];
    if (n <= 16)
      steps.splice(1, 0, {
        action: 'İlgili işlem ekranını aç.',
        expected: '“' + state.requirements.at(-1).title + '” işlemi için gerekli alanlar görünür.',
      });
    if (n === 27)
      steps.splice(
        0,
        steps.length,
        { action: 'Öğrenci hesabına giriş yap.', expected: 'Öğrenci paneli açılır.' },
        { action: 'Müsait bir kitap seç.', expected: 'Kitap ödünç alınabilir görünür.' },
        { action, expected },
        { action: 'Aktif ödünç listesini ve kopya durumunu kontrol et.', expected: check },
      );
    act(
      'test.save',
      { projectId, requirementId, title: label, precondition: condition, steps },
      n % 2 ? 'Mehmet' : 'Zeynep',
    );
  }
}
const dates = ['2026-11-09', '2026-11-23', '2026-12-07', '2026-12-21', '2027-01-04'];
const bounds = [0, 3, 8, 13, 18, 22];
const plans = [
  'Kullanıcı ve hesap yönetimi',
  'Envanter ve arama',
  'Ödünç alma ve iade',
  'Rezervasyon ve ceza',
  'Bildirim ve raporlama',
].map((name, i) => ({
  projectId,
  name: 'Sprint ' + (i + 1) + ' — ' + name,
  goal: [
    'Hesap erişimini ve yetki sınırlarını doğrula.',
    'Katalog kayıtlarını ve filtreleri kontrol et.',
    'Kitap sınırını, teslim tarihini ve iadeleri doğrula.',
    'Rezervasyon sırasını ve borç işlemlerini doğrula.',
    'Bildirimleri ve rapor çıktılarını kontrol et.',
  ][i],
  start: dates[i],
  end: new Date(Date.parse(dates[i]) + 13 * 86400000).toISOString().slice(0, 10),
  state: i < 3 ? 'active' : 'planned',
  requirementIds: state.requirements.slice(bounds[i], bounds[i + 1]).map((r) => r.id),
}));
for (const plan of plans) act('sprint.save', plan);
const failures = {
  29: 'Teslim tarihi 9 Aralık yerine 8 Aralık hesaplandı.',
  30: 'Yıl 2027 yerine 2026 kaldı.',
  31: 'Ödenmemiş borca rağmen ödünç onaylandı.',
  33: 'Pasif hesap uyarısı çıkmadı ve işlem kabul edildi.',
  35: 'İade kaydedildi ancak iki günlük ceza oluşmadı.',
};
function run(n, attempt = 1) {
  const test = state.tests[n - 1],
    sp = state.sprints.find((x) => x.requirementIds.includes(test.requirementId));
  const tester = n === 27 ? (attempt === 2 ? 'Zeynep' : 'Mehmet') : n % 2 ? 'Mehmet' : 'Zeynep';
  const changes = {};
  if (failures[n]) {
    if (n !== 35) changes[1] = failures[n];
    changes[2] = {
      29: 'Kayıtta 08.12.2026 görünüyor.',
      30: 'Kayıtta 08.01.2026 görünüyor.',
      31: 'Yeni ödünç oluştu.',
      33: 'Kopya ödünçte görünüyor.',
      35: 'Borç bakiyesi değişmedi.',
    }[n];
  }
  if (n === 27 && attempt === 1) {
    changes[2] = 'Sistem dördüncü kitabı verdi.';
    changes[3] = 'Kitap sayısı 4 oldu.';
  }
  if (n === 27 && attempt === 2) changes[2] = 'İşlem engellendi ama limit uyarısı gösterilmedi.';
  const startIndex = state.events.length;
  const id = act('run.start', { testId: test.id, sprintId: sp.id, tester }, tester);
  test.steps.forEach((step, index) =>
    act(
      'run.step',
      {
        id,
        index,
        result: changes[index] ? 'fail' : 'pass',
        actual: changes[index] || 'Örnek gözlem · ' + step.expected,
      },
      tester,
    ),
  );
  act(
    'run.finish',
    { id, note: 'Demo · ' + (Object.values(changes)[0] || 'Tüm kontroller geçti.') },
    tester,
  );
  const r = state.runs.at(-1);
  const time =
    Date.parse(sp.start + 'T07:00:00Z') +
    (n < 25 ? (n <= 10 ? n - 1 : n - 11) * 720 : r.number * 60) * 60000;
  state.events.slice(startIndex).forEach((e, i) => {
    e.at = new Date(time + i * 60000).toISOString();
  });
  r.startedAt = state.events[startIndex].at;
  r.finishedAt = state.events.at(-1).at;
}
run(25);
run(26);
run(27);
run(27, 2);
run(27, 3);
for (let n = 1; n <= 35; n++) if (n < 25 || n > 27) run(n);
for (let i = 0; i < 2; i++)
  act('sprint.save', { ...plans[i], id: state.sprints[i].id, state: 'completed' });
const current = [...new Map(state.runs.map((r) => [r.testId, runStatus(r)])).values()];
assert.deepEqual(
  [
    state.epics.length,
    state.requirements.length,
    state.tests.length,
    state.tests.flatMap((t) => t.steps).length,
    state.runs.length,
    current.filter((x) => x === 'pass').length,
    current.filter((x) => x === 'fail').length,
  ],
  [9, 22, 61, 200, 37, 30, 5],
);

if (
  process.env.DATABASE_URL ||
  !['localhost', '127.0.0.1'].includes(process.env.POSTGRES_HOST || '127.0.0.1') ||
  process.env.NODE_ENV === 'production'
)
  throw Error('Yalnızca yerel demo için.');
async function save() {
  const c = await pool.connect();
  let wrote = false;
  try {
    await c.query('BEGIN');
    await c.query('SELECT revision FROM app_meta WHERE id=1 FOR UPDATE');
    if ((await c.query('SELECT 1 FROM projects WHERE name=$1', [title])).rowCount) {
      console.log('Demo zaten mevcut.');
      await c.query('ROLLBACK');
      return;
    }
    const admins = (await c.query('SELECT id FROM app_users WHERE is_admin AND active')).rows;
    assert.equal(admins.length, 1);
    await persistChanges(c, emptyState(), state);
    for (const u of accounts) {
      await c.query('INSERT INTO app_users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [
        u.id,
        u.name,
        u.email,
        await hashPassword(u.password),
      ]);
    }
    for (const u of [...accounts, { id: admins[0].id, role: 'pm' }]) {
      await c.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)', [
        projectId,
        u.id,
        u.role,
      ]);
    }
    await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
    writeFileSync(
      file,
      'Yalnızca yerel kütüphane demosu için. Paylaşmayın.\r\n' +
        accounts.map((u) => [u.name, u.role, u.email, u.password].join('  ')).join('\r\n'),
      { flag: 'wx', mode: 0o600 },
    );
    wrote = true;
    await c.query('COMMIT');
    console.log('Demo kaydedildi.', projectId);
  } catch (e) {
    await c.query('ROLLBACK');
    if (wrote) unlinkSync(file);
    throw e;
  } finally {
    c.release();
  }
}
try {
  await save();
} finally {
  await pool.end();
}
