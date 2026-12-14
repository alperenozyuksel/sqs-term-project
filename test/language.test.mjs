import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { count, language, locale, message, setLanguage, tr } from '../public/i18n.mjs';

test('Turkish is the default, and an unknown language cannot override the selection', () => {
  assert.equal(language, 'tr');
  assert.equal(tr('Proje ağacı'), 'Proje ağacı');
  assert.equal(count(3, 'çalıştırma'), '3 çalıştırma');
  setLanguage('en');
  setLanguage('unknown');
  assert.equal(locale(), 'en-GB');
  assert.equal(count(1, 'gereksinim'), '1 requirement');
  assert.equal(count(2, 'gereksinim'), '2 requirements');
  setLanguage('tr');
  assert.equal(locale(), 'tr-TR');
});

test('English API messages and history preserve names and project titles', () => {
  setLanguage('en');
  assert.equal(message('E-posta veya şifre hatalı.'), 'Incorrect email or password.');
  assert.equal(
    message('Proje adı: 1–100 karakter girin.'),
    'Project name: enter 1–100 characters.',
  );
  assert.equal(message('Çağrı: FR-01 oluşturuldu'), 'Çağrı: FR-01 created');
  assert.equal(
    message('Proje oluşturuldu: FR-01 oluşturuldu'),
    'Project created: FR-01 oluşturuldu',
  );
  assert.equal(message('Ada: Çalıştırma #2, adım 3: fail'), 'Ada: Run #2, step 3: fail');
  setLanguage('tr');
  assert.equal(message('Başarısız'), 'Başarısız');
});

test('each literal UI label has an English translation', () => {
  setLanguage('en');
  for (const page of ['app.js', 'login.js']) {
    const source = readFileSync(new URL('../public/' + page, import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/\btr\(\s*'([^']+)'/g)) {
      assert.notEqual(tr(key), key);
    }
  }
  setLanguage('tr');
});
