import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roleCan, hashPassword, verifyPassword, csrfCheck } from '../auth.mjs';

test('project roles allow only their respective writes', () => {
  assert.equal(roleCan('qa', 'requirement.save'), false);
  assert.equal(roleCan('qa', 'run.step'), true);
  assert.equal(roleCan('ba', 'requirement.save'), true);
  assert.equal(roleCan('ba', 'project.archive'), false);
  assert.equal(roleCan('pm', 'sprint.save'), true);
  assert.equal(roleCan('pm', 'run.step'), false);
  assert.equal(roleCan(null, 'project.save'), false);
});
test('password hash verifies exact password and rejects wrong or malformed input', async () => {
  const hash = await hashPassword('Test-only-long-password');
  assert.equal(await verifyPassword('Test-only-long-password', hash), true);
  assert.equal(await verifyPassword('Wrong-password-value', hash), false);
  assert.equal(await verifyPassword(null, hash), false);
  await assert.rejects(
    () => hashPassword('short'),
    (e) => e.status === 422,
  );
});
test('CSRF check rejects missing, wrong and multibyte input', () => {
  const session = { csrf: 'a'.repeat(64) };
  for (const token of [undefined, 'b'.repeat(64), 'ü'.repeat(64)])
    assert.throws(
      () => csrfCheck({ headers: { 'x-csrf-token': token } }, session),
      (e) => e.status === 403,
    );
  assert.doesNotThrow(() => csrfCheck({ headers: { 'x-csrf-token': session.csrf } }, session));
});
