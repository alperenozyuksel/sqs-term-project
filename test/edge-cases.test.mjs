import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedState, applyAction, requirementStatus } from '../domain.mjs';

test('project edit and archive preserve related history', () => {
  let s = seedState();
  const project = s.projects[0],
    history = structuredClone(s.runs);
  s = applyAction(s, 'project.save', { ...project, name: 'Updated project' }).state;
  assert.equal(s.projects[0].name, 'Updated project');
  s = applyAction(s, 'project.archive', { id: project.id }).state;
  assert.equal(s.projects[0].archived, true);
  assert.deepEqual(s.runs, history);
});
test('archived epics cannot receive new requirements', () => {
  let s = seedState();
  s = applyAction(s, 'epic.archive', { id: s.epics[0].id }).state;
  assert.throws(
    () => applyAction(s, 'requirement.save', { ...s.requirements[0], id: undefined }),
    /etkin bir epic/,
  );
});
test('step ordering is retained and changes the test version', () => {
  const s = seedState(),
    t = s.tests[0],
    steps = [...t.steps].reverse();
  const out = applyAction(s, 'test.save', { ...t, steps }).state;
  assert.deepEqual(out.tests[0].steps, steps);
  assert.equal(out.tests[0].version, t.version + 1);
  assert.deepEqual(out.runs[0].steps, s.runs[0].steps);
});
test('impossible and reversed sprint dates are rejected', () => {
  const s = seedState(),
    sp = s.sprints[0];
  for (const patch of [{ start: '2026-02-30' }, { end: '2026-01-01' }])
    assert.throws(() => applyAction(s, 'sprint.save', { ...sp, ...patch }), /tarih|tarihi/);
});
test('open run prevents removing its scope or deactivating sprint', () => {
  let s = seedState();
  s = applyAction(s, 'run.start', { testId: s.tests[0].id, sprintId: s.sprints[0].id }).state;
  const sp = s.sprints[0];
  assert.throws(() => applyAction(s, 'sprint.save', { ...sp, state: 'planned' }), /devam eden/);
  assert.throws(() => applyAction(s, 'sprint.save', { ...sp, requirementIds: [] }), /devam eden/);
});
test('every linked test must pass, not just one', () => {
  let s = seedState();
  const r = s.requirements[1],
    sp = s.sprints[0];
  assert.equal(requirementStatus(s, r.id, sp.id), 'pass');
  s = applyAction(s, 'test.copy', { id: s.tests[1].id }).state;
  assert.equal(requirementStatus(s, r.id, sp.id), 'waiting');
});
test('invalid input shape is rejected without changing source state', () => {
  const s = seedState(),
    copy = structuredClone(s);
  for (const input of [null, [], 42])
    assert.throws(() => applyAction(s, 'project.save', input), /nesne/);
  assert.deepEqual(s, copy);
});
test('malformed test step has a validation error', () => {
  const s = seedState();
  assert.throws(
    () => applyAction(s, 'test.save', { ...s.tests[0], steps: [null] }),
    (error) => error.status === 422,
  );
});
