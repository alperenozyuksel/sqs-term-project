import { uploadEvidence, downloadEvidence } from './evidence.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import pool from './db.js';
import { initialize, getState, mutate } from './store.mjs';
import { board, runStatus } from './domain.mjs';
import {
  setupStatus,
  setup,
  login,
  sessionFor,
  cookie,
  authenticate,
  csrfCheck,
  logout,
  team,
  createUser,
  saveMember,
  setActive,
} from './auth.mjs';
import { importLibrary } from './library-import.mjs';
await initialize();
const libraryResult = await importLibrary();
if (libraryResult) console.log('Library demo:', libraryResult);
const port = Number(process.env.PORT || 3000);
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
const files = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/login': ['login.html', 'text/html'],
  '/login.css': ['login.css', 'text/css'],
  '/i18n.mjs': ['i18n.mjs', 'text/javascript'],
  '/language.css': ['language.css', 'text/css'],
  '/login.js': ['login.js', 'text/javascript'],
  '/modern.css': ['modern.css', 'text/css'],
};
function json(res, status, value) {
  res.writeHead(status, {
    ...headers,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(value));
}
async function body(req) {
  if (!String(req.headers['content-type']).startsWith('application/json'))
    throw Object.assign(new Error('JSON içerik türü gerekiyor.'), { status: 415 });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 128 * 1024) throw Object.assign(new Error('İstek çok büyük.'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw Object.assign(new Error('Geçerli bir JSON nesnesi gönderin.'), { status: 400 });
  }
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST') {
      const expected = process.env.PUBLIC_ORIGIN || `http://${req.headers.host}`;
      if (
        req.headers['sec-fetch-site'] === 'cross-site' ||
        (req.headers.origin && req.headers.origin !== expected)
      )
        return json(res, 403, { error: 'Farklı kaynaktan gelen istek reddedildi.' });
    }
    if (req.method === 'GET' && url.pathname === '/healthz')
      return json(res, 200, { status: 'ok' });
    if (req.method === 'GET' && url.pathname === '/readyz') {
      try {
        await pool.query('SELECT revision FROM app_meta WHERE id=1');
        return json(res, 200, { status: 'ready' });
      } catch {
        return json(res, 503, { status: 'database unavailable' });
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/auth/status')
      return json(res, 200, await setupStatus());
    if (req.method === 'POST' && ['/api/auth/login', '/api/auth/setup'].includes(url.pathname)) {
      const data = await body(req),
        ip = req.socket.remoteAddress || 'unknown';
      const user = url.pathname.endsWith('setup') ? await setup(data, ip) : await login(data, ip);
      const session = await sessionFor(user);
      res.setHeader('Set-Cookie', cookie(session.token));
      return json(res, 200, { user, csrf: session.csrf });
    }
    const session = await authenticate(req);
    if (url.pathname.startsWith('/api/') && !session)
      return json(res, 401, { error: 'Devam etmek için giriş yapın.' });
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) csrfCheck(req, session);
    if (req.method === 'GET' && url.pathname === '/api/auth/me')
      return json(res, 200, { user: session.user, csrf: session.csrf });
    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      await logout(session);
      res.setHeader('Set-Cookie', cookie('', true));
      return json(res, 200, { message: 'Oturum kapatıldı.' });
    }
    if (req.method === 'GET' && url.pathname === '/api/team')
      return json(res, 200, await team(session.user, url.searchParams.get('projectId')));
    if (req.method === 'POST' && url.pathname === '/api/users')
      return json(res, 201, await createUser(session.user, await body(req)));
    if (req.method === 'POST' && url.pathname === '/api/members')
      return json(res, 200, await saveMember(session.user, await body(req)));
    if (req.method === 'POST' && url.pathname === '/api/users/status')
      return json(res, 200, await setActive(session.user, await body(req)));
    if (req.method === 'POST' && url.pathname === '/api/evidence')
      return json(res, 201, await uploadEvidence(req, url.searchParams, session.user));
    if (req.method === 'GET' && url.pathname === '/api/evidence') {
      const file = await downloadEvidence(url.searchParams.get('id'), session.user);
      res.writeHead(200, {
        ...headers,
        'Cache-Control': 'no-store',
        'Content-Type': file.mime,
        'Content-Length': file.bytes.length,
        'Content-Disposition':
          "attachment; filename*=UTF-8''" + encodeURIComponent(file.name).replaceAll("'", '%27'),
      });
      return res.end(file.bytes);
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const state = await getState(session.user);
      return json(res, 200, {
        ...state,
        boards: Object.fromEntries(state.sprints.map((s) => [s.id, board(state, s.id)])),
        runStatuses: Object.fromEntries(state.runs.map((r) => [r.id, runStatus(r)])),
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/revision') {
      const {
        rows: [row],
      } = await pool.query('SELECT revision FROM app_meta WHERE id=1');
      return json(res, 200, row);
    }
    if (req.method === 'GET' && url.pathname === '/api/projects')
      return json(res, 200, (await getState(session.user)).projects);
    if (req.method === 'POST' && url.pathname === '/api/action') {
      const expected = process.env.PUBLIC_ORIGIN || `http://${req.headers.host}`;
      if (req.headers.origin && req.headers.origin !== expected)
        return json(res, 403, { error: 'Farklı kaynaktan gelen istek reddedildi.' });
      const { action, input, revision } = await body(req);
      if (typeof action !== 'string' || !Number.isSafeInteger(revision) || revision < 0)
        return json(res, 400, { error: 'İşlem ve sürüm bilgisi gerekiyor.' });
      const result = await mutate(action, input, revision, session.user);
      return json(res, 200, { entityId: result.entityId, message: result.message });
    }
    if (req.method === 'GET' && files[url.pathname]) {
      if (url.pathname === '/' && !session) {
        res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      const [file, type] = files[url.pathname],
        content = await readFile(new URL(`./public/${file}`, import.meta.url));
      res.writeHead(200, {
        ...headers,
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(content);
      return;
    }
    json(res, 404, { error: 'Adres bulunamadı.' });
  } catch (error) {
    if (!error.status) console.error('İstek hatası:', error.code || error.name);
    if (!res.destroyed && !res.headersSent)
      json(res, error.status || 500, {
        error: error.status ? error.message : 'Sunucu işlemi tamamlayamadı.',
      });
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log(`TestDesk: http://localhost:${port}`),
);
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 20000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
