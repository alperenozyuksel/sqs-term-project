// Real PostgreSQL tests in a disposable, uniquely named schema.
import { randomBytes, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import pool from '../db.js';
const schema = 'sqs_test_' + Date.now();
const port = Number(process.env.TEST_PORT || 4313);
const base = `http://127.0.0.1:${port}`;
const processes = [];
const setupCode = randomBytes(32).toString('hex');
const digest = createHash('sha256').update(setupCode).digest('hex');
let authCookie = '',
  csrf = '';
const credentials = {
  name: 'Test Administrator',
  email: 'admin@example.test',
  password: 'Integration-only-password-2026',
};
let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('PASS ' + name);
}
async function start(p, setupDigest = digest) {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      DB_SCHEMA: schema,
      NODE_ENV: 'production',
      PUBLIC_ORIGIN: 'https://testdesk.example.test',
      SETUP_CODE_SHA256: setupDigest,
      PORT: String(p),
      HOST: '127.0.0.1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  processes.push(child);
  let output = '';
  child.stdout.on('data', (x) => (output += x));
  child.stderr.on('data', (x) => (output += x));
  for (let n = 0; n < 100; n++) {
    if (child.exitCode !== null) throw new Error('Test sunucusu açılamadı: ' + output);
    try {
      if ((await fetch(`http://127.0.0.1:${p}/readyz`)).ok) return child;
    } catch {}
    await delay(100);
  }
  throw new Error('Test sunucusu zaman aşımı.');
}
async function stop(child) {
  if (child.exitCode === null && child.signalCode === null) {
    const ended = once(child, 'exit');
    child.kill();
    await ended;
  }
}
const state = async (url = base) =>
  (await fetch(url + '/api/state', { headers: { Cookie: authCookie } })).json();
async function action(action, input, revision, url = base) {
  const response = await fetch(url + '/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ action, input, revision: revision ?? (await state(url)).revision }),
  });
  return { status: response.status, data: await response.json() };
}
async function act(a, i) {
  const r = await action(a, i);
  assert.equal(r.status, 200, JSON.stringify(r));
  return r.data.entityId;
}
try {
  await pool.query(`CREATE SCHEMA ${schema}`);
  await pool.query(
    `CREATE TABLE ${schema}.projects(id UUID PRIMARY KEY,name VARCHAR(100) NOT NULL,description TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  );
  await pool.query(
    `INSERT INTO ${schema}.projects(id,name) VALUES('11111111-1111-4111-8111-111111111111','Legacy project')`,
  );
  const register = (code) =>
    fetch(base + '/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://testdesk.example.test' },
      body: JSON.stringify({ ...credentials, setupCode: code }),
    });
  const closedServer = await start(port, '');
  const denied = await register(setupCode);
  check('production setup closed without a digest', () => assert.equal(denied.status, 403));
  await stop(closedServer);
  let app = await start(port);
  let anonymous = await fetch(base + '/api/state');
  check('anonymous project data is blocked', () => assert.equal(anonymous.status, 401));
  for (const code of [undefined, 'wrong']) {
    const rejected = await register(code);
    check('missing or invalid setup code rejected', () => assert.equal(rejected.status, 403));
  }
  const setupResponse = await register(setupCode);
  assert.equal(setupResponse.status, 200);
  const afterSetup = await (await fetch(base + '/api/auth/status')).json();
  check('setup closes after registration', () => assert.equal(afterSetup.setupAllowed, false));
  check('HTTPS session is secure', () =>
    assert.match(setupResponse.headers.get('set-cookie'), /; Secure/),
  );
  const owner = await setupResponse.json();
  authCookie = setupResponse.headers.get('set-cookie').split(';')[0];
  csrf = owner.csrf;
  check('session cookie is HttpOnly and SameSite', () =>
    assert.match(setupResponse.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/),
  );
  const initial = await state();
  check('first administrator retains existing project', () => {
    assert.equal(initial.projects.length, 1);
    assert.equal(initial.projects[0].name, 'Legacy project');
    assert.equal(initial.memberships[initial.projects[0].id], 'pm');
  });
  const p = await act('project.save', { name: 'Integration project', description: 'Persistent' });
  const e = await act('epic.save', { projectId: p, title: 'Loans', priority: 'high' });
  const r = await act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Three books max',
    criteria: 'Fourth loan is rejected',
    priority: 'high',
  });
  const t = await act('test.save', {
    projectId: p,
    requirementId: r,
    title: 'Loan limit',
    steps: [
      { action: 'Open account', expected: 'Three loans' },
      { action: 'Borrow fourth', expected: 'Rejected' },
    ],
  });
  const sp = await act('sprint.save', {
    projectId: p,
    name: 'Sprint 1',
    start: '2026-12-11',
    end: '2026-12-25',
    state: 'active',
    requirementIds: [r],
  });
  let run = await act('run.start', { testId: t, sprintId: sp, tester: 'Integration QA' });
  await act('run.step', { id: run, index: 0, result: 'pass' });
  await act('run.step', { id: run, index: 1, result: 'fail', actual: 'No limit warning' });
  let s = await state();
  check('failed step reaches board immediately', () =>
    assert.equal(s.boards[sp][0].status, 'fail'),
  );
  const upload = (
    id,
    session = { cookie: authCookie, csrf },
    name = 'kanıt.txt',
    mime = 'text/plain',
    bytes = 'test kanıtı',
  ) =>
    fetch(base + '/api/evidence?' + new URLSearchParams({ run: id, step: 1, name }), {
      method: 'POST',
      headers: { Cookie: session.cookie, 'X-CSRF-Token': session.csrf, 'Content-Type': mime },
      body: bytes,
    });
  const invalid = await upload(run, undefined, 'invalid.png', 'image/png');
  check('invalid image content rejected', () => assert.equal(invalid.status, 415));
  const attached = await upload(run);
  assert.equal(attached.status, 201);
  const { file } = await attached.json();
  const download = (cookie) =>
    fetch(base + '/api/evidence?id=' + file.id, { headers: { Cookie: cookie } });
  await act('run.finish', { id: run });
  const closed = await upload(run);
  check('closed evidence is immutable', () => assert.equal(closed.status, 422));
  const old = structuredClone((await state()).runs[0]);
  let result = await action('run.step', { id: run, index: 1, result: 'pass' });
  check('completed history is immutable', () => assert.equal(result.status, 422));
  run = await act('run.start', { testId: t, sprintId: sp, tester: 'Second run' });
  for (let index = 0; index < 2; index++) await act('run.step', { id: run, index, result: 'pass' });
  s = await state();
  check('all steps pass before sealing history', () =>
    assert.equal(s.boards[sp][0].status, 'pass'),
  );
  await act('run.finish', { id: run });
  check('old failed snapshot is preserved', () => assert.deepEqual(s.runs[0], old));
  await act('requirement.save', { ...s.requirements[0], criteria: 'Updated acceptance criteria' });
  s = await state();
  check('changed definition requires retest', () =>
    assert.equal(s.boards[sp][0].status, 'waiting'),
  );
  const copied = await act('test.copy', { id: t });
  s = await state();
  check('copy includes steps and no results', () => {
    assert.deepEqual(s.tests.find((x) => x.id === copied).steps, s.tests[0].steps);
    assert.equal(s.runs.length, 2);
  });
  const revision = s.revision;
  const [a, b] = await Promise.all([
    action('project.save', { id: p, name: 'Concurrent A' }, revision),
    action('project.save', { id: p, name: 'Concurrent B' }, revision),
  ]);
  check('concurrent edits return one success and one conflict', () =>
    assert.deepEqual([a.status, b.status].sort(), [200, 409]),
  );
  await start(port + 1);
  const other = `http://127.0.0.1:${port + 1}`;
  const otherState = await state(other),
    primaryState = await state();
  check('second process reads same data', () => assert.deepEqual(otherState, primaryState));
  const saved = await state();
  await stop(app);
  app = await start(port);
  s = await state();
  check('restart preserves complete state', () => assert.deepEqual(s, saved));
  const binary = await download(authCookie);
  const savedText = await binary.text();
  check('evidence survives restart and is download-only', () => {
    assert.equal(savedText, 'test kanıtı');
    assert.match(binary.headers.get('content-disposition'), /^attachment/);
    assert.equal(s.evidence[0].step, 1);
  });
  const p2 = await act('project.save', { name: 'Other project' });
  result = await action('test.save', {
    projectId: p2,
    requirementId: r,
    title: 'Invalid cross-project test',
    steps: [{ action: 'x', expected: 'y' }],
  });
  check('cross-project links rejected', () => assert.equal(result.status, 422));
  const before = (await state()).revision;
  result = await action('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Missing criteria',
    criteria: '',
    priority: 'high',
  });
  assert.equal(result.status, 422);
  s = await state();
  check('validation failure rolls back', () => assert.equal(s.revision, before));
  let response = await fetch(base + '/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://untrusted.example' },
    body: '{}',
  });
  check('cross-origin write rejected', () => assert.equal(response.status, 403));
  response = await fetch(base + '/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: authCookie, 'X-CSRF-Token': csrf },
    body: '{',
  });
  check('malformed JSON rejected', () => assert.equal(response.status, 400));
  response = await fetch(base + '/.env');
  check('environment file is not served', () => assert.equal(response.status, 404));
  response = await fetch(base + '/');
  check('HTML has security headers', () =>
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/),
  );

  async function post(path, data, session = { cookie: authCookie, csrf }) {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: session.cookie || '',
        'X-CSRF-Token': session.csrf || '',
      },
      body: JSON.stringify(data),
    });
    return {
      status: res.status,
      data: await res.json(),
      cookie: res.headers.get('set-cookie')?.split(';')[0],
    };
  }
  async function userState(session) {
    return (await fetch(base + '/api/state', { headers: { Cookie: session.cookie } })).json();
  }
  async function userAction(session, action, input) {
    return post(
      '/api/action',
      { action, input, revision: (await userState(session)).revision },
      session,
    );
  }
  result = await post('/api/auth/setup', { ...credentials, setupCode }, {});
  check('setup cannot create a second administrator', () => assert.equal(result.status, 409));
  const accounts = {};
  for (const role of ['pm', 'ba', 'qa']) {
    const email = role + '@example.test';
    const created = await post('/api/users', {
      name: role.toUpperCase() + ' User',
      email,
      password: credentials.password,
    });
    assert.equal(created.status, 201);
    result = await post('/api/members', { projectId: p, email, role });
    assert.equal(result.status, 200);
    const signed = await post('/api/auth/login', { email, password: credentials.password }, {});
    assert.equal(signed.status, 200);
    accounts[role] = { cookie: signed.cookie, csrf: signed.data.csrf, id: created.data.id, email };
  }
  const unauthorized = await upload(run, accounts.ba);
  check('BA cannot upload evidence', () => assert.equal(unauthorized.status, 403));
  const qaState = await userState(accounts.qa);
  check('member sees only assigned project', () => {
    assert.equal(qaState.projects.length, 1);
    assert.equal(qaState.projects[0].id, p);
  });
  result = await userAction(accounts.qa, 'requirement.save', {
    ...qaState.requirements[0],
    title: 'Forbidden edit',
  });
  check('QA cannot edit requirements', () => assert.equal(result.status, 403));
  result = await userAction(accounts.ba, 'test.copy', { id: t });
  check('BA cannot change QA tests', () => assert.equal(result.status, 403));
  result = await userAction(accounts.pm, 'project.save', { id: p2, name: 'Cross-project attempt' });
  check('PM cannot edit an unassigned project', () => assert.equal(result.status, 403));
  result = await userAction(accounts.ba, 'requirement.save', {
    ...qaState.requirements[0],
    criteria: 'BA approved criteria',
  });
  check('BA can edit assigned requirements', () => assert.equal(result.status, 200));
  result = await userAction(accounts.pm, 'sprint.save', {
    ...qaState.sprints[0],
    goal: 'PM updated goal',
  });
  check('PM can manage sprint', () => assert.equal(result.status, 200));
  result = await userAction(accounts.pm, 'project.save', { name: 'PM-owned project' });
  check('PM can create a project and becomes its manager', () => assert.equal(result.status, 200));
  const pmCreated = result.data.entityId,
    pmView = await userState(accounts.pm);
  assert.equal(pmView.memberships[pmCreated], 'pm');
  result = await userAction(accounts.qa, 'project.save', { name: 'Forbidden project' });
  check('QA cannot create a project', () => assert.equal(result.status, 403));
  result = await userAction(accounts.qa, 'run.start', {
    testId: t,
    sprintId: sp,
    tester: 'Forged identity',
  });
  assert.equal(result.status, 200);
  const qr = result.data.entityId;
  const afterRun = await userState(accounts.qa);
  check('QA result identity comes from authenticated user', () =>
    assert.equal(afterRun.runs.find((x) => x.id === qr).tester, 'QA User'),
  );
  response = await fetch(base + '/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: accounts.qa.cookie },
    body: JSON.stringify({ action: 'run.finish', input: { id: qr }, revision: afterRun.revision }),
  });
  check('missing CSRF token rejected', () => assert.equal(response.status, 403));
  result = await post(
    '/api/users',
    { name: 'Escalation', email: 'escalation@example.test', password: credentials.password },
    accounts.qa,
  );
  check('ordinary user cannot create accounts', () => assert.equal(result.status, 403));
  result = await post(
    '/api/members',
    { projectId: p, email: accounts.qa.email, role: 'pm' },
    accounts.qa,
  );
  check('QA cannot promote own role', () => assert.equal(result.status, 403));
  await post('/api/members', { projectId: p, email: accounts.ba.email, role: 'remove' });
  const privateFile = await download(accounts.ba.cookie);
  check('removed user cannot download evidence', () => assert.equal(privateFile.status, 404));
  const removed = await userState(accounts.ba);
  assert.equal(removed.evidence.length, 0);
  check('membership removal immediately hides project', () =>
    assert.equal(removed.projects.length, 0),
  );
  await post('/api/users/status', { id: accounts.qa.id, active: false });
  response = await fetch(base + '/api/state', { headers: { Cookie: accounts.qa.cookie } });
  check('deactivation invalidates existing sessions', () => assert.equal(response.status, 401));
  result = await post(
    '/api/auth/login',
    { email: accounts.qa.email, password: credentials.password },
    {},
  );
  check('disabled user cannot log in', () => assert.equal(result.status, 401));
  await post('/api/auth/logout', {}, accounts.pm);
  response = await fetch(base + '/api/state', { headers: { Cookie: accounts.pm.cookie } });
  check('logout revokes token in database', () => assert.equal(response.status, 401));
  result = await post(
    '/api/auth/login',
    { email: accounts.pm.email, password: 'Incorrect-long-password' },
    {},
  );
  check('wrong password is rejected', () => assert.equal(result.status, 401));
  const logged = await post(
    '/api/auth/login',
    { email: accounts.pm.email, password: credentials.password },
    {},
  );
  await pool.query(
    `UPDATE ${schema}.auth_sessions SET expires_at=NOW()-INTERVAL '1 minute' WHERE user_id=$1`,
    [accounts.pm.id],
  );
  response = await fetch(base + '/api/state', { headers: { Cookie: logged.cookie } });
  check('expired session cannot access project data', () => assert.equal(response.status, 401));
  for (let i = 0; i < 11; i++)
    result = await post(
      '/api/auth/login',
      { email: 'rate-limit@example.test', password: 'Wrong-long-password' },
      {},
    );
  check('excessive login attempts are throttled', () => assert.equal(result.status, 429));
  const stored = await pool.query(`SELECT password_hash FROM ${schema}.app_users`);
  check('passwords are salted hashes', () => {
    assert.ok(
      stored.rows.every(
        (x) =>
          x.password_hash.startsWith('scrypt$') && !x.password_hash.includes(credentials.password),
      ),
    );
    assert.equal(new Set(stored.rows.map((x) => x.password_hash)).size, stored.rows.length);
  });
  await pool.query(`ALTER TABLE ${schema}.app_meta RENAME TO app_meta_unavailable`);
  response = await fetch(base + '/readyz');
  check('readiness fails when schema is unavailable', () => assert.equal(response.status, 503));
  response = await fetch(base + '/healthz');
  check('liveness remains independent of database', () => assert.equal(response.status, 200));
  await pool.query(`ALTER TABLE ${schema}.app_meta_unavailable RENAME TO app_meta`);
  console.log(`${passed} integration checks passed; user data untouched.`);
} finally {
  for (const child of processes) await stop(child);
  // schema is generated above, not taken from user input or database contents.
  if (!/^sqs_test_[0-9]+$/.test(schema)) throw new Error('Unsafe test cleanup target');
  await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await pool.end();
}
