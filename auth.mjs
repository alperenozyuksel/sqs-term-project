import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import pool from './db.js';
const derive = promisify(scrypt);
const sha = (value) => createHash('sha256').update(value).digest('hex');
const fail = (message, status = 422) => {
  throw Object.assign(new Error(message), { status });
};
const roles = ['pm', 'ba', 'qa'];
const localSetup = () =>
  process.env.NODE_ENV !== 'production' &&
  !process.env.PUBLIC_ORIGIN &&
  (!process.env.HOST || process.env.HOST === '127.0.0.1');
export const setupAllowed = () =>
  localSetup() ||
  (process.env.PUBLIC_ORIGIN?.startsWith('https://') === true &&
    /^[a-f0-9]{64}$/.test(process.env.SETUP_CODE_SHA256 || ''));
let hashing = 0;
async function key(password, salt) {
  if (hashing >= 2) fail('Sunucu meşgul. Biraz sonra yeniden deneyin.', 503);
  hashing++;
  try {
    return await derive(password, salt, 64, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 });
  } finally {
    hashing--;
  }
}
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128)
    fail('Şifre 12–128 karakter olmalı.');
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${(await key(password, salt)).toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [, salt, encoded] = stored.split('$');
  const actual = await key(password, salt);
  const expected = Buffer.from(encoded, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  isAdmin: u.is_admin,
  active: u.active,
});
function identity(data) {
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 100)
    fail('Ad 1–100 karakter olmalı.');
  if (
    typeof data.email !== 'string' ||
    data.email.length > 254 ||
    !/^\S+@\S+\.\S+$/.test(data.email)
  )
    fail('Geçerli bir e-posta adresi girin.');
  return { name: data.name.trim(), email: data.email.trim().toLowerCase() };
}
export async function authSchema(client) {
  await client.query(`CREATE TABLE IF NOT EXISTS app_users(
    id UUID PRIMARY KEY,name VARCHAR(100) NOT NULL,email VARCHAR(254) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS project_members(
      project_id UUID NOT NULL REFERENCES projects(id),user_id UUID NOT NULL REFERENCES app_users(id),
      role TEXT NOT NULL CHECK(role IN ('pm','ba','qa')),PRIMARY KEY(project_id,user_id));
    CREATE TABLE IF NOT EXISTS auth_sessions(
      token_hash TEXT PRIMARY KEY,user_id UUID NOT NULL REFERENCES app_users(id),
      expires_at TIMESTAMPTZ NOT NULL);
    CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions(user_id);
    CREATE TABLE IF NOT EXISTS login_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until_at TIMESTAMPTZ NOT NULL);`);
}
export async function setupStatus() {
  const {
    rows: [row],
  } = await pool.query('SELECT EXISTS(SELECT 1 FROM app_users) AS configured');
  return {
    setupRequired: !row.configured,
    setupAllowed: !row.configured && setupAllowed(),
    setupCodeRequired: !row.configured && !localSetup(),
  };
}
export async function transaction(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT revision FROM app_meta WHERE id=1 FOR UPDATE');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
async function limit(keyValue, max) {
  const {
    rows: [row],
  } = await pool.query(
    `INSERT INTO login_limits(key,count,until_at) VALUES($1,1,NOW()+INTERVAL '15 minutes')
    ON CONFLICT(key) DO UPDATE SET count=CASE WHEN login_limits.until_at<NOW() THEN 1 ELSE login_limits.count+1 END,
    until_at=CASE WHEN login_limits.until_at<NOW() THEN NOW()+INTERVAL '15 minutes' ELSE login_limits.until_at END RETURNING count`,
    [sha(keyValue)],
  );
  if (row.count > max) fail('Çok fazla deneme yapıldı. 15 dakika sonra yeniden deneyin.', 429);
}
export async function setup(data, ip) {
  if (!setupAllowed()) fail('İlk hesap kurulumu bu ortamda kapalı.', 403);
  if (!localSetup()) {
    const supplied = typeof data.setupCode === 'string' ? data.setupCode.trim() : '';
    if (
      !supplied ||
      !timingSafeEqual(
        Buffer.from(sha(supplied), 'hex'),
        Buffer.from(process.env.SETUP_CODE_SHA256, 'hex'),
      )
    )
      fail('Kurulum kodu geçersiz.', 403);
  }
  await limit('setup:' + ip, 10);
  if (!(await setupStatus()).setupRequired) fail('İlk hesap zaten oluşturuldu.', 409);
  const user = identity(data),
    passwordHash = await hashPassword(data.password);
  return transaction(async (c) => {
    if ((await c.query('SELECT id FROM app_users LIMIT 1')).rowCount)
      fail('İlk hesap zaten oluşturuldu.', 409);
    const {
      rows: [created],
    } = await c.query(
      'INSERT INTO app_users(id,name,email,password_hash,is_admin) VALUES($1,$2,$3,$4,TRUE) RETURNING *',
      [randomUUID(), user.name, user.email, passwordHash],
    );
    await c.query(
      "INSERT INTO project_members(project_id,user_id,role) SELECT id,$1,'pm' FROM projects",
      [created.id],
    );
    await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
    return publicUser(created);
  });
}
const dummy = 'scrypt$00000000000000000000000000000000$' + '00'.repeat(64);
export async function login(data, ip) {
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase().slice(0, 254) : '';
  await limit('ip:' + ip, 60);
  await limit('account:' + email, 10);
  const {
    rows: [user],
  } = await pool.query('SELECT * FROM app_users WHERE email=$1', [email]);
  const valid = await verifyPassword(data.password, user?.password_hash || dummy);
  if (!valid || !user?.active) fail('E-posta veya şifre hatalı.', 401);
  return publicUser(user);
}
export async function sessionFor(user) {
  const token = randomBytes(32).toString('hex');
  await pool.query(
    'DELETE FROM auth_sessions WHERE expires_at<NOW(); DELETE FROM login_limits WHERE until_at<NOW()',
  );
  await pool.query(
    "INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '12 hours')",
    [sha(token), user.id],
  );
  return { token, csrf: sha('csrf:' + token) };
}
function cookieToken(req) {
  return (
    (req.headers.cookie || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith('sqs_session='))
      ?.slice(12) || ''
  );
}
export function cookie(token, clear = false) {
  const secure =
    process.env.PUBLIC_ORIGIN?.startsWith('https://') || process.env.COOKIE_SECURE === 'true';
  return `sqs_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 43200}${secure ? '; Secure' : ''}`;
}
export async function authenticate(req) {
  const token = cookieToken(req);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const {
    rows: [user],
  } = await pool.query(
    'SELECT u.* FROM auth_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.active=TRUE',
    [sha(token)],
  );
  return user
    ? { user: publicUser(user), csrf: sha('csrf:' + token), tokenHash: sha(token) }
    : null;
}
export function csrfCheck(req, session) {
  const supplied = req.headers['x-csrf-token'];
  if (
    typeof supplied !== 'string' ||
    !/^[a-f0-9]{64}$/.test(supplied) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(session.csrf))
  )
    fail('Oturum doğrulaması başarısız. Sayfayı yenileyin.', 403);
}
export async function logout(session) {
  await pool.query('DELETE FROM auth_sessions WHERE token_hash=$1', [session.tokenHash]);
}
export async function permissions(c, user, projectId) {
  const {
    rows: [fresh],
  } = await c.query('SELECT * FROM app_users WHERE id=$1 AND active=TRUE', [user.id]);
  if (!fresh) fail('Oturum sona erdi.', 401);
  if (fresh.is_admin) return 'admin';
  const {
    rows: [member],
  } = await c.query('SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2', [
    projectId,
    user.id,
  ]);
  return member?.role || null;
}
export function roleCan(role, action) {
  if (role === 'admin') return true;
  if (role === 'pm') return /^(project|epic|sprint)\./.test(action) || action === 'member.save';
  if (role === 'ba') return action === 'requirement.save';
  if (role === 'qa') return /^(test|run)\./.test(action);
  return false;
}
export async function authorize(c, state, action, input, user) {
  if (!user) fail('Giriş yapmalısınız.', 401);
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Geçersiz işlem verisi.');
  if (action === 'project.save' && !input.id) {
    const role = await permissions(c, user, null);
    const { rowCount } = await c.query(
      "SELECT 1 FROM project_members WHERE user_id=$1 AND role='pm' LIMIT 1",
      [user.id],
    );
    if (role !== 'admin' && !rowCount)
      fail('Yeni proje oluşturmak için PM yetkisi gerekiyor.', 403);
    return;
  }
  const kinds = {
    project: 'projects',
    epic: 'epics',
    requirement: 'requirements',
    test: 'tests',
    sprint: 'sprints',
    run: 'runs',
  };
  const kind = kinds[action.split('.')[0]];
  if (!kind) fail('İşlem tanınmıyor.');
  let projectId = input.projectId;
  if (input.id) {
    const entity = state[kind].find((x) => x.id === input.id);
    if (!entity) fail('Kayıt bulunamadı.', 404);
    projectId = kind === 'projects' ? entity.id : entity.projectId;
  }
  if (action === 'run.start') projectId = state.tests.find((x) => x.id === input.testId)?.projectId;
  if (!roleCan(await permissions(c, user, projectId), action))
    fail('Bu işlem için yetkiniz yok.', 403);
}
export async function scopeState(c, state, user) {
  const role = await permissions(c, user, null);
  const { rows } = await c.query('SELECT project_id,role FROM project_members WHERE user_id=$1', [
    user.id,
  ]);
  const memberships = Object.fromEntries(rows.map((x) => [x.project_id, x.role]));
  const allowed = new Set(
    state.projects.filter((p) => role === 'admin' || memberships[p.id]).map((p) => p.id),
  );
  state.projects = state.projects.filter((p) => allowed.has(p.id));
  for (const kind of ['epics', 'requirements', 'tests', 'sprints', 'runs', 'events'])
    state[kind] = state[kind].filter((x) => allowed.has(x.projectId));
  state.memberships = memberships;
  state.user = {
    ...user,
    isAdmin: role === 'admin',
    canCreateProjects: role === 'admin' || rows.some((x) => x.role === 'pm'),
  };
  return state;
}
export async function team(user, projectId) {
  projectId = projectId || null;
  const role = await permissions(pool, user, projectId);
  if (!role) fail('Bu projeye erişiminiz yok.', 403);
  const { rows: members } = await pool.query(
    'SELECT u.id,u.name,u.email,u.active,u.is_admin,m.role FROM project_members m JOIN app_users u ON u.id=m.user_id WHERE m.project_id=$1 ORDER BY u.name',
    [projectId],
  );
  const users =
    role === 'admin'
      ? (await pool.query('SELECT id,name,email,active FROM app_users ORDER BY name')).rows
      : [];
  return {
    members,
    users,
    canManage: role === 'admin' || role === 'pm',
    isAdmin: role === 'admin',
  };
}
export async function createUser(actor, data) {
  if ((await permissions(pool, actor, null)) !== 'admin')
    fail('Kullanıcı oluşturma yetkiniz yok.', 403);
  const user = identity(data),
    hash = await hashPassword(data.password);
  try {
    return await transaction(async (c) => {
      if ((await permissions(c, actor, null)) !== 'admin') fail('Yetkiniz yok.', 403);
      const {
        rows: [row],
      } = await c.query(
        'INSERT INTO app_users(id,name,email,password_hash) VALUES($1,$2,$3,$4) RETURNING *',
        [randomUUID(), user.name, user.email, hash],
      );
      await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
      return publicUser(row);
    });
  } catch (e) {
    if (e.code === '23505') fail('Bu e-posta zaten kayıtlı.', 409);
    throw e;
  }
}
export async function saveMember(actor, data) {
  if (!roles.includes(data.role) && data.role !== 'remove') fail('Geçersiz rol.');
  return transaction(async (c) => {
    const role = await permissions(c, actor, data.projectId);
    if (!['admin', 'pm'].includes(role)) fail('Üye yönetimi yetkiniz yok.', 403);
    const {
      rows: [target],
    } = await c.query('SELECT id,name FROM app_users WHERE lower(email)=$1 AND active=TRUE', [
      String(data.email || '')
        .trim()
        .toLowerCase(),
    ]);
    if (!target) fail('Etkin kullanıcı bulunamadı. Önce yönetici hesabı oluşturmalı.', 404);
    if (target.id === actor.id && role !== 'admin' && data.role !== 'pm')
      fail('Kendi proje yöneticisi rolünüzü kaldıramazsınız.');
    if (data.role === 'remove')
      await c.query('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2', [
        data.projectId,
        target.id,
      ]);
    else
      await c.query(
        'INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(project_id,user_id) DO UPDATE SET role=EXCLUDED.role',
        [data.projectId, target.id, data.role],
      );
    await c.query(
      'INSERT INTO activity_events(id,project_id,at,action,message) VALUES($1,$2,NOW(),$3,$4)',
      [randomUUID(), data.projectId, 'member.save', `${actor.name}: ${target.name} — ${data.role}`],
    );
    await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
    return { message: 'Proje üyeliği güncellendi.' };
  });
}
export async function setActive(actor, data) {
  return transaction(async (c) => {
    if ((await permissions(c, actor, null)) !== 'admin') fail('Yetkiniz yok.', 403);
    if (typeof data.active !== 'boolean' || data.id === actor.id)
      fail('Kendi hesabınızı kapatamazsınız.');
    const result = await c.query('UPDATE app_users SET active=$1 WHERE id=$2 AND is_admin=FALSE', [
      data.active,
      data.id,
    ]);
    if (!result.rowCount) fail('Kullanıcı bulunamadı.', 404);
    if (!data.active) await c.query('DELETE FROM auth_sessions WHERE user_id=$1', [data.id]);
    await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
    return { message: 'Kullanıcı durumu güncellendi.' };
  });
}
