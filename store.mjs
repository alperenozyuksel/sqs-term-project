import { evidenceSchema, listEvidence } from './evidence.mjs';
import pool from './db.js';
import { randomUUID } from 'node:crypto';
import { emptyState, applyAction } from './domain.mjs';
import { authSchema, authorize, scopeState } from './auth.mjs';

// SQL identifiers below are fixed by the developer. Values use parameters.
const f = (column, type) => ({ column, type });
const project = f('project_id', 'UUID NOT NULL REFERENCES projects(id)');
const tables = {
  projects: {
    table: 'projects',
    fields: {
      name: f('name', 'VARCHAR(100) NOT NULL'),
      description: f('description', "TEXT NOT NULL DEFAULT ''"),
      archived: f('archived', 'BOOLEAN NOT NULL DEFAULT FALSE'),
      createdAt: f('created_at', 'TIMESTAMPTZ NOT NULL DEFAULT NOW()'),
    },
  },
  epics: {
    table: 'epics',
    fields: {
      projectId: project,
      code: f('code', 'TEXT NOT NULL'),
      title: f('title', 'VARCHAR(120) NOT NULL'),
      description: f('description', "TEXT NOT NULL DEFAULT ''"),
      priority: f('priority', "TEXT NOT NULL DEFAULT 'medium'"),
      archived: f('archived', 'BOOLEAN NOT NULL DEFAULT FALSE'),
    },
  },
  requirements: {
    table: 'requirements',
    fields: {
      projectId: project,
      epicId: f('epic_id', 'UUID REFERENCES epics(id)'),
      code: f('code', "TEXT NOT NULL DEFAULT ''"),
      title: f('title', 'VARCHAR(200) NOT NULL'),
      description: f('description', "TEXT NOT NULL DEFAULT ''"),
      criteria: f('acceptance_criteria', "TEXT NOT NULL DEFAULT ''"),
      priority: f('priority', "TEXT NOT NULL DEFAULT 'medium'"),
      version: f('version', 'INTEGER NOT NULL DEFAULT 1'),
    },
  },
  tests: {
    table: 'test_cases',
    fields: {
      projectId: project,
      requirementId: f('requirement_id', 'UUID NOT NULL REFERENCES requirements(id)'),
      code: f('code', 'TEXT NOT NULL'),
      title: f('title', 'VARCHAR(160) NOT NULL'),
      precondition: f('precondition', "TEXT NOT NULL DEFAULT ''"),
      steps: f('steps', 'JSONB NOT NULL'),
      version: f('version', 'INTEGER NOT NULL'),
      archived: f('archived', 'BOOLEAN NOT NULL DEFAULT FALSE'),
    },
  },
  sprints: {
    table: 'sprints',
    fields: {
      summary: f('summary', "TEXT NOT NULL DEFAULT ''"),
      projectId: project,
      name: f('name', 'VARCHAR(100) NOT NULL'),
      goal: f('goal', "TEXT NOT NULL DEFAULT ''"),
      start: f('start_date', 'TEXT NOT NULL'),
      end: f('end_date', 'TEXT NOT NULL'),
      state: f('state', 'TEXT NOT NULL'),
      requirementIds: f('requirement_ids', "JSONB NOT NULL DEFAULT '[]'"),
    },
  },
  runs: {
    table: 'test_runs',
    fields: {
      projectId: project,
      testId: f('test_id', 'UUID NOT NULL REFERENCES test_cases(id)'),
      sprintId: f('sprint_id', 'UUID NOT NULL REFERENCES sprints(id)'),
      snapshot: f('snapshot', 'JSONB NOT NULL'),
    },
  },
  events: {
    table: 'activity_events',
    fields: {
      projectId: project,
      at: f('at', 'TIMESTAMPTZ NOT NULL DEFAULT NOW()'),
      action: f('action', 'TEXT NOT NULL'),
      message: f('message', 'TEXT NOT NULL'),
    },
  },
};

export async function initialize() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4132026)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS app_meta(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 0, schema_version INTEGER NOT NULL DEFAULT 0)',
    );
    await client.query('INSERT INTO app_meta(id) VALUES(1) ON CONFLICT DO NOTHING');
    const {
      rows: [meta],
    } = await client.query('SELECT * FROM app_meta WHERE id=1 FOR UPDATE');
    if (meta.schema_version < 1) {
      for (const { table, fields } of Object.values(tables)) {
        await client.query(`CREATE TABLE IF NOT EXISTS ${table}(id UUID PRIMARY KEY)`);
        await client.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS seq BIGSERIAL`);
        for (const { column, type } of Object.values(fields))
          await client.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type}`);
        if (fields.projectId)
          await client.query(
            `CREATE INDEX IF NOT EXISTS ${table}_project_idx ON ${table}(project_id)`,
          );
      }
      const { rows: legacy } = await client.query(
        'SELECT DISTINCT project_id FROM requirements WHERE epic_id IS NULL',
      );
      for (const row of legacy) {
        const epicId = randomUUID();
        await client.query(
          "INSERT INTO epics(id,project_id,code,title) VALUES($1,$2,'EP-01','İlk gereksinimler')",
          [epicId, row.project_id],
        );
        await client.query(
          'UPDATE requirements SET epic_id=$1 WHERE project_id=$2 AND epic_id IS NULL',
          [epicId, row.project_id],
        );
      }
      await client.query(
        "WITH numbered AS (SELECT id,row_number() OVER(PARTITION BY project_id ORDER BY seq) AS n FROM requirements) UPDATE requirements r SET code='FR-'||lpad(n.n::text,2,'0') FROM numbered n WHERE r.id=n.id AND r.code=''",
      );
      await client.query('ALTER TABLE requirements ALTER COLUMN epic_id SET NOT NULL');
      await client.query('UPDATE app_meta SET schema_version=1 WHERE id=1');
    }
    await authSchema(client);
    if (meta.schema_version < 2) {
      await client.query(
        "ALTER TABLE sprints ADD COLUMN IF NOT EXISTS summary TEXT NOT NULL DEFAULT ''",
      );
      await evidenceSchema(client);
      await client.query('UPDATE app_meta SET schema_version=2 WHERE id=1');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
async function read(client) {
  const state = emptyState();
  const {
    rows: [meta],
  } = await client.query('SELECT revision FROM app_meta WHERE id=1');
  state.revision = meta.revision;
  for (const [kind, { table, fields }] of Object.entries(tables)) {
    const columns = Object.entries(fields)
      .map(([key, field]) => `${field.column} AS "${key}"`)
      .join(',');
    const { rows } = await client.query(`SELECT id,${columns} FROM ${table} ORDER BY seq`);
    state[kind] = rows.map((row) =>
      kind === 'runs'
        ? row.snapshot
        : Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
              key,
              value instanceof Date ? value.toISOString() : value,
            ]),
          ),
    );
  }
  return state;
}
export async function getState(user) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const state = await scopeState(client, await read(client), user);
    state.evidence = await listEvidence(
      client,
      state.runs.map((r) => r.id),
    );
    await client.query('COMMIT');
    return state;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function mutate(action, input, revision, user) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // PostgreSQL serializes writes across app replicas; no process-local state.
    await client.query('SELECT revision FROM app_meta WHERE id=1 FOR UPDATE');
    const before = await read(client);
    await authorize(client, before, action, input, user);
    if (revision !== before.revision)
      throw Object.assign(
        new Error('Başka pencerede değişiklik yapıldı. Bilgiler yenilendi; yeniden deneyin.'),
        { status: 409 },
      );
    const result = applyAction(
      before,
      action,
      action === 'run.start' ? { ...input, tester: user.name } : input,
    );
    result.state.events.at(-1).message = `${user.name}: ${result.state.events.at(-1).message}`;
    await persistChanges(client, before, result.state);
    if (action === 'project.save' && !input.id) {
      await client.query(
        "INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,'pm')",
        [result.entityId, user.id],
      );
    }
    await client.query('UPDATE app_meta SET revision=$1 WHERE id=1', [result.state.revision]);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function persistChanges(client, before, after) {
  for (const [kind, { table, fields }] of Object.entries(tables)) {
    const old = new Map(before[kind].map((row) => [row.id, JSON.stringify(row)]));
    for (const entity of after[kind]) {
      if (old.get(entity.id) === JSON.stringify(entity)) continue;
      const source = kind === 'runs' ? { ...entity, snapshot: entity } : entity;
      const columns = ['id', ...Object.values(fields).map((field) => field.column)];
      const values = [
        entity.id,
        ...Object.entries(fields).map(([key, field]) =>
          field.type.startsWith('JSONB') ? JSON.stringify(source[key]) : source[key],
        ),
      ];
      await client.query(
        `INSERT INTO ${table}(${columns.join(',')}) VALUES(${values.map((_, i) => '$' + (i + 1)).join(',')}) ON CONFLICT(id) DO UPDATE SET ${columns
          .slice(1)
          .map((c) => `${c}=EXCLUDED.${c}`)
          .join(',')}`,
        values,
      );
    }
  }
}
