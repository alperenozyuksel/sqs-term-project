import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregate,
  seedState,
  applyAction,
  requirementStatus,
  runStatus,
  board,
} from '../domain.mjs';
const fixture = () => {
  let s = seedState();
  return {
    get state() {
      return s;
    },
    act(a, i) {
      const out = applyAction(s, a, i);
      s = out.state;
      return out.entityId;
    },
  };
};
function newRun(f, testIndex = 0) {
  return f.act('run.start', {
    testId: f.state.tests[testIndex].id,
    sprintId: f.state.sprints[0].id,
    tester: 'Test QA',
  });
}
function finishPass(f, key) {
  const r = f.state.runs.find((x) => x.id === key);
  r.steps.forEach((_, index) =>
    f.act('run.step', { id: key, index, result: 'pass', actual: 'Beklenen sonuç' }),
  );
  f.act('run.finish', { id: key, note: 'Tekrar test başarılı' });
}
test('başarısızlık önceliklidir; boş ve eksik testler doğrulanmaz', () => {
  assert.equal(aggregate([]), 'waiting');
  assert.equal(aggregate(['pass', 'waiting']), 'waiting');
  assert.equal(aggregate(['pass', 'fail', 'waiting']), 'fail');
  assert.equal(aggregate(['pass', 'pass']), 'pass');
});
test('demo panosu bir başarısız, bir başarılı ve bir bekleyen gereksinim içerir', () => {
  const s = seedState();
  assert.deepEqual(
    board(s, s.sprints[0].id).map((x) => x.status),
    ['fail', 'pass', 'waiting'],
  );
});
test('yeni başarılı çalıştırma eski başarısız kaydı değiştirmez', () => {
  const f = fixture(),
    old = structuredClone(f.state.runs[0]),
    r = newRun(f);
  finishPass(f, r);
  assert.equal(
    requirementStatus(f.state, f.state.requirements[0].id, f.state.sprints[0].id),
    'pass',
  );
  assert.deepEqual(f.state.runs[0], old);
  assert.equal(runStatus(old), 'fail');
});
test('tamamlanan çalıştırma adımları değiştirilemez', () => {
  const f = fixture();
  assert.throws(
    () => f.act('run.step', { id: f.state.runs[0].id, index: 0, result: 'pass' }),
    /değiştirilemez/,
  );
});
test('bütün adımlar başarılı olduğunda sonuç anında doğrulanır', () => {
  const f = fixture(),
    key = newRun(f);
  for (let index = 0; index < 3; index++) f.act('run.step', { id: key, index, result: 'pass' });
  assert.equal(
    requirementStatus(f.state, f.state.requirements[0].id, f.state.sprints[0].id),
    'pass',
  );
  f.act('run.finish', { id: key });
  assert.equal(
    requirementStatus(f.state, f.state.requirements[0].id, f.state.sprints[0].id),
    'pass',
  );
});
test('eksik adımla tamamlamaya ve eşzamanlı ikinci çalıştırmaya izin verilmez', () => {
  const f = fixture(),
    key = newRun(f);
  assert.throws(() => f.act('run.finish', { id: key }), /Bütün adımlar/);
  assert.throws(() => newRun(f), /açık bir çalıştırması/);
});
test('tek başarısız adım panoya anında yansır', () => {
  const f = fixture(),
    key = newRun(f, 1);
  f.act('run.step', { id: key, index: 0, result: 'fail' });
  assert.equal(
    requirementStatus(f.state, f.state.requirements[1].id, f.state.sprints[0].id),
    'fail',
  );
});
test('test tanımı sürümlenir; eski sonuçlar yeni tanımı doğrulamaz', () => {
  const f = fixture(),
    t = structuredClone(f.state.tests[1]),
    old = structuredClone(f.state.runs[1]);
  f.act('test.save', { ...t, title: 'Güncel test başlığı' });
  assert.equal(requirementStatus(f.state, t.requirementId, f.state.sprints[0].id), 'waiting');
  assert.deepEqual(f.state.runs[1], old);
});
test('kabul kriteri değişikliği yeniden test gerektirir', () => {
  const f = fixture(),
    r = f.state.requirements[1];
  f.act('requirement.save', { ...r, criteria: 'Yeni kabul koşulu' });
  assert.equal(requirementStatus(f.state, r.id, f.state.sprints[0].id), 'waiting');
});
test('test kopyası adımları taşır ama geçmiş veya sonuç taşımaz', () => {
  const f = fixture(),
    n = f.state.runs.length,
    key = f.act('test.copy', { id: f.state.tests[1].id });
  assert.equal(f.state.runs.length, n);
  assert.deepEqual(f.state.tests.find((t) => t.id === key).steps, f.state.tests[1].steps);
  assert.equal(
    requirementStatus(f.state, f.state.requirements[1].id, f.state.sprints[0].id),
    'waiting',
  );
});
test('sprint kapsamı ve aktif durum doğrulanır', () => {
  const f = fixture(),
    sp = f.state.sprints[0];
  f.act('sprint.save', { ...sp, requirementIds: [f.state.requirements[1].id] });
  assert.throws(() => newRun(f), /kapsamında değil/);
  f.act('sprint.save', { ...f.state.sprints[0], state: 'planned' });
  assert.throws(() => newRun(f, 1), /Aktif/);
});
test('başka sprintteki başarılı sonuç mevcut sprinti doğrulamaz', () => {
  const f = fixture(),
    sp = f.state.sprints[0];
  const key = f.act('sprint.save', { ...sp, id: undefined, name: 'Sprint 2', state: 'active' });
  assert.equal(requirementStatus(f.state, f.state.requirements[1].id, key), 'waiting');
});
test('arşivlenmiş projede veri korunur ve değişiklik engellenir', () => {
  const f = fixture(),
    p = f.state.projects[0];
  f.act('project.archive', { id: p.id });
  assert.equal(f.state.runs.length, 2);
  assert.throws(() => newRun(f), /Arşivlenmiş/);
  f.act('project.archive', { id: p.id });
  assert.ok(newRun(f));
});
test('testi olmayan gereksinim bekler; hatalı işlem önceki durumu değiştirmez', () => {
  const f = fixture(),
    before = structuredClone(f.state);
  assert.throws(
    () =>
      f.act('test.save', {
        projectId: before.projects[0].id,
        requirementId: before.requirements[0].id,
        title: 'Boş test',
        steps: [],
      }),
    /test adımı/,
  );
  assert.deepEqual(f.state, before);
  const key = f.act('requirement.save', {
    ...before.requirements[0],
    id: undefined,
    title: 'Yeni iş',
  });
  assert.equal(requirementStatus(f.state, key, before.sprints[0].id), 'waiting');
});
