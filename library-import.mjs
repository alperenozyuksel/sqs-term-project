import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { transaction } from './auth.mjs';
import { emptyState } from './domain.mjs';
import { persistChanges } from './store.mjs';

// Optional private VibeHub mount. No HTTP endpoint or user-supplied file paths.
export async function importLibrary(path = '/config/library.json.gz') {
  let data;
  try {
    data = await readFile(path);
  } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
  return transaction(async (c) => {
    // transaction locks app_meta before any checks, including across replicas.
    if ((await c.query('SELECT 1 FROM projects LIMIT 1')).rowCount) return 'skipped';
    const { rows: users } = await c.query('SELECT id,is_admin,active FROM app_users');
    if (users.length !== 1 || !users[0].is_admin || !users[0].active) return 'skipped';
    const { state, members, files } = JSON.parse(
      gunzipSync(data, { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8'),
    );
    assert.equal(state.projects.length, 1);
    const project = state.projects[0];
    assert.equal(project.name, 'Üniversite Kütüphane Otomasyon Sistemi · Demo');
    for (const key of ['epics', 'requirements', 'tests', 'sprints', 'runs', 'events'])
      assert(state[key].every((x) => x.projectId === project.id));
    assert.deepEqual(members.map((x) => x.role).sort(), ['ba', 'pm', 'qa', 'qa']);
    await persistChanges(c, emptyState(), state);
    for (const m of members) {
      assert(/^(ahmet|ayse|mehmet|zeynep)@kutuphane\.example\.test$/.test(m.email));
      assert(/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(m.hash));
      await c.query('INSERT INTO app_users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [
        m.id,
        m.name,
        m.email,
        m.hash,
      ]);
    }
    for (const m of [...members, { id: users[0].id, role: 'pm' }])
      await c.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)', [
        project.id,
        m.id,
        m.role,
      ]);
    for (const f of files) {
      const bytes = Buffer.from(f.bytes, 'base64');
      assert.equal(f.mime, 'image/png');
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert(state.runs.some((r) => r.id === f.run_id && r.steps[f.step]));
      await c.query(
        'INSERT INTO run_evidence(id,run_id,step,name,mime,bytes,author,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [f.id, f.run_id, f.step, f.name, f.mime, bytes, f.author ?? users[0].id, f.created_at],
      );
    }
    await c.query('UPDATE app_meta SET revision=revision+1 WHERE id=1');
    return 'imported';
  });
}
