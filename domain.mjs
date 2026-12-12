import { randomUUID } from 'node:crypto';
export const emptyState = () => ({
  projects: [],
  epics: [],
  requirements: [],
  tests: [],
  sprints: [],
  runs: [],
  events: [],
  revision: 0,
});
const stamp = () => new Date().toISOString();
const id = () => randomUUID();
const fail = (message) => {
  const error = new Error(message);
  error.status = 422;
  throw error;
};
const text = (value, name, max = 500) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail(`${name}: 1–${max} karakter girin.`);
  return value.trim();
};
const oneOf = (v, values, name) => (values.includes(v) ? v : fail(`${name} geçersiz.`));
const optional = (v, max = 1000) => (v == null || v === '' ? '' : text(v, 'Metin', max));
const get = (s, kind, key) => s[kind].find((x) => x.id === key) || fail('Kayıt bulunamadı.');
const projectActive = (s, key) => {
  const p = get(s, 'projects', key);
  if (p.archived) fail('Arşivlenmiş projeyi önce geri açın.');
  return p;
};
export function aggregate(values) {
  if (values.includes('fail')) return 'fail';
  return values.length && values.every((x) => x === 'pass') ? 'pass' : 'waiting';
}
export function runStatus(run) {
  return aggregate(run.results);
}
export function latestRun(s, testId, sprintId) {
  const t = get(s, 'tests', testId),
    r = get(s, 'requirements', t.requirementId);
  return s.runs
    .filter(
      (x) =>
        x.testId === t.id &&
        x.testVersion === t.version &&
        x.requirementVersion === r.version &&
        x.sprintId === (sprintId || null),
    )
    .at(-1);
}
export function requirementStatus(s, requirementId, sprintId) {
  return aggregate(
    s.tests
      .filter((x) => x.requirementId === requirementId && !x.archived)
      .map((t) => {
        const run = latestRun(s, t.id, sprintId);
        return run ? runStatus(run) : 'waiting';
      }),
  );
}
export function board(s, sprintId) {
  const sp = get(s, 'sprints', sprintId);
  return sp.requirementIds.map((key) => {
    const r = get(s, 'requirements', key);
    return {
      ...r,
      status: requirementStatus(s, key, sprintId),
      testCount: s.tests.filter((t) => t.requirementId === key && !t.archived).length,
    };
  });
}
export function applyAction(original, action, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    fail('İşlem verisi bir nesne olmalı.');
  const s = structuredClone(original);
  let entity;
  let message;
  const existing = (kind) => get(s, kind, input.id);
  const code = (kind, prefix, projectId) =>
    `${prefix}-${String(s[kind].filter((x) => x.projectId === projectId).length + 1).padStart(2, '0')}`;
  if (action === 'project.save') {
    entity = input.id ? existing('projects') : { id: id(), archived: false, createdAt: stamp() };
    entity.name = text(input.name, 'Proje adı', 100);
    entity.description = optional(input.description);
    if (!input.id) s.projects.push(entity);
    message = `Proje ${input.id ? 'düzenlendi' : 'oluşturuldu'}: ${entity.name}`;
  } else if (action === 'project.archive') {
    entity = existing('projects');
    entity.archived = !entity.archived;
    message = `Proje ${entity.archived ? 'arşivlendi' : 'geri açıldı'}: ${entity.name}`;
  } else if (action === 'epic.save') {
    const old = input.id ? existing('epics') : null;
    const projectId = old?.projectId || input.projectId;
    projectActive(s, projectId);
    entity = old || { id: id(), projectId, code: code('epics', 'EP', projectId), archived: false };
    entity.title = text(input.title, 'Epic başlığı', 120);
    entity.description = optional(input.description);
    entity.priority = oneOf(input.priority, ['low', 'medium', 'high'], 'Öncelik');
    if (!old) s.epics.push(entity);
    message = `${entity.code} epic ${old ? 'düzenlendi' : 'oluşturuldu'}`;
  } else if (action === 'epic.archive') {
    entity = existing('epics');
    projectActive(s, entity.projectId);
    entity.archived = !entity.archived;
    message = `${entity.code} ${entity.archived ? 'arşivlendi' : 'geri açıldı'}`;
  } else if (action === 'requirement.save') {
    const old = input.id ? existing('requirements') : null;
    const projectId = old?.projectId || input.projectId;
    projectActive(s, projectId);
    const ep = get(s, 'epics', input.epicId);
    if (ep.projectId !== projectId || ep.archived) fail('Aynı projeden etkin bir epic seçin.');
    entity = old || {
      id: id(),
      projectId,
      code: code('requirements', 'FR', projectId),
      version: 0,
    };
    const values = {
      epicId: ep.id,
      title: text(input.title, 'Gereksinim', 160),
      description: optional(input.description),
      criteria: text(input.criteria, 'Kabul kriterleri', 2000),
      priority: oneOf(input.priority, ['low', 'medium', 'high'], 'Öncelik'),
    };
    const changed =
      !old || ['epicId', 'title', 'description', 'criteria'].some((k) => entity[k] !== values[k]);
    Object.assign(entity, values);
    if (changed) entity.version++;
    if (!old) s.requirements.push(entity);
    message = `${entity.code} ${old ? 'düzenlendi' : 'oluşturuldu'}${old && changed ? '; yeni tanım için test tekrarı gerekiyor' : ''}`;
  } else if (action === 'test.save') {
    const old = input.id ? existing('tests') : null;
    const projectId = old?.projectId || input.projectId;
    projectActive(s, projectId);
    const r = get(s, 'requirements', input.requirementId);
    if (r.projectId !== projectId) fail('Gereksinim aynı projede olmalı.');
    if (!Array.isArray(input.steps) || input.steps.length < 1 || input.steps.length > 30)
      fail('1–30 test adımı gerekiyor.');
    if (input.steps.some((x) => !x || typeof x !== 'object' || Array.isArray(x)))
      fail('Test adımı bir nesne olmalı.');
    const steps = input.steps.map((x) => ({
      action: text(x.action, 'Test adımı', 500),
      expected: text(x.expected, 'Beklenen sonuç', 500),
    }));
    entity = old || {
      id: id(),
      projectId,
      code: code('tests', 'TC', projectId),
      version: 0,
      archived: false,
    };
    const title = text(input.title, 'Test adı', 160),
      precondition = optional(input.precondition);
    if (
      !old ||
      entity.title !== title ||
      entity.requirementId !== r.id ||
      entity.precondition !== precondition ||
      JSON.stringify(entity.steps) !== JSON.stringify(steps)
    )
      entity.version++;
    Object.assign(entity, { title, requirementId: r.id, precondition, steps });
    if (!old) s.tests.push(entity);
    message = `${entity.code} test tanımı ${old ? 'düzenlendi' : 'oluşturuldu'}`;
  } else if (action === 'test.copy') {
    const source = existing('tests');
    projectActive(s, source.projectId);
    entity = {
      ...structuredClone(source),
      id: id(),
      code: code('tests', 'TC', source.projectId),
      title: source.title.slice(0, 145) + ' (kopya)',
      version: 1,
      archived: false,
    };
    s.tests.push(entity);
    message = `${source.code}, ${entity.code} olarak kopyalandı; sonuçlar kopyalanmadı`;
  } else if (action === 'test.archive') {
    entity = existing('tests');
    projectActive(s, entity.projectId);
    entity.archived = !entity.archived;
    message = `${entity.code} ${entity.archived ? 'arşivlendi' : 'geri açıldı'}`;
  } else if (action === 'sprint.save') {
    const old = input.id ? existing('sprints') : null,
      projectId = old?.projectId || input.projectId;
    projectActive(s, projectId);
    const date = (v) => {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(v || '') ||
        Number.isNaN(Date.parse(v)) ||
        new Date(v).toISOString().slice(0, 10) !== v
      )
        fail('Geçerli tarih girin.');
      return v;
    };
    const start = date(input.start),
      end = date(input.end);
    if (end < start) fail('Bitiş tarihi başlangıçtan önce olamaz.');
    if (!Array.isArray(input.requirementIds)) fail('Gereksinim listesi geçersiz.');
    const ids = [...new Set(input.requirementIds)];
    ids.forEach((key) => {
      if (get(s, 'requirements', key).projectId !== projectId)
        fail('Başka projenin gereksinimi eklenemez.');
    });
    const state = oneOf(input.state, ['planned', 'active', 'completed'], 'Sprint durumu');
    if (
      old &&
      s.runs.some((x) => x.sprintId === old.id && x.state === 'running') &&
      (state !== 'active' || old.requirementIds.some((key) => !ids.includes(key)))
    )
      fail('Önce devam eden test çalıştırmalarını tamamlayın.');
    if (
      old?.state === 'completed' &&
      state === 'completed' &&
      JSON.stringify(ids) !== JSON.stringify(old.requirementIds)
    )
      fail('Kapsamı değiştirmeden önce sprinti yeniden açın.');
    if (
      state === 'completed' &&
      s.runs.some((x) => x.sprintId === old?.id && x.state === 'running')
    )
      fail('Önce devam eden test çalıştırmalarını tamamlayın.');
    entity = old || { id: id(), projectId, summary: '' };
    Object.assign(entity, {
      name: text(input.name, 'Sprint adı', 100),
      goal: optional(input.goal),
      start,
      end,
      state,
      requirementIds: ids,
    });
    if (!old) s.sprints.push(entity);
    message = `Sprint kaydedildi: ${entity.name}`;
  } else if (action === 'sprint.summary') {
    entity = existing('sprints');
    projectActive(s, entity.projectId);
    entity.summary = text(input.summary, 'Sprint özeti', 1500);
    message = 'Sprint özeti kaydedildi: ' + entity.name;
  } else if (action === 'run.start') {
    const t = get(s, 'tests', input.testId),
      r = get(s, 'requirements', t.requirementId);
    projectActive(s, t.projectId);
    if (t.archived) fail('Arşivlenmiş test çalıştırılamaz.');
    const sp = get(s, 'sprints', input.sprintId);
    if (sp.projectId !== t.projectId || !sp.requirementIds.includes(r.id))
      fail('Testin gereksinimi sprint kapsamında değil.');
    if (sp.state !== 'active') fail('Test yürütmek için sprinti Aktif yapın.');
    if (s.runs.some((x) => x.testId === t.id && x.sprintId === sp.id && x.state === 'running'))
      fail('Bu testin açık bir çalıştırması var. Önce onu tamamlayın.');
    entity = {
      id: id(),
      projectId: t.projectId,
      number: s.runs.filter((x) => x.projectId === t.projectId).length + 1,
      testId: t.id,
      testCode: t.code,
      testVersion: t.version,
      testTitle: t.title,
      requirementId: r.id,
      requirementCode: r.code,
      requirementVersion: r.version,
      requirementTitle: r.title,
      criteria: r.criteria,
      epicTitle: get(s, 'epics', r.epicId).title,
      sprintId: sp.id,
      sprintName: sp.name,
      tester: text(input.tester || 'QA', 'Test uzmanı', 100),
      precondition: t.precondition,
      steps: structuredClone(t.steps),
      results: t.steps.map(() => 'waiting'),
      actuals: t.steps.map(() => ''),
      note: '',
      state: 'running',
      startedAt: stamp(),
      finishedAt: null,
    };
    s.runs.push(entity);
    message = `Çalıştırma #${entity.number} başlatıldı: ${t.code}`;
  } else if (action === 'run.step') {
    entity = existing('runs');
    projectActive(s, entity.projectId);
    if (entity.state !== 'running')
      fail('Tamamlanmış çalıştırma değiştirilemez; yeni çalıştırma başlatın.');
    if (!Number.isInteger(input.index) || input.index < 0 || input.index >= entity.steps.length)
      fail('Adım bulunamadı.');
    entity.results[input.index] = oneOf(input.result, ['pass', 'fail', 'waiting'], 'Adım sonucu');
    entity.actuals[input.index] = optional(input.actual);
    message = `Çalıştırma #${entity.number}, adım ${input.index + 1}: ${input.result}`;
  } else if (action === 'run.finish') {
    entity = existing('runs');
    projectActive(s, entity.projectId);
    if (entity.state !== 'running') fail('Çalıştırma zaten tamamlanmış.');
    if (entity.results.includes('waiting')) fail('Bütün adımların sonucunu kaydedin.');
    entity.state = 'completed';
    entity.finishedAt = stamp();
    entity.note = optional(input.note, 2000);
    message = `Çalıştırma #${entity.number} tamamlandı: ${runStatus(entity)}`;
  } else fail('İşlem tanınmıyor.');
  s.events.push({
    id: id(),
    at: stamp(),
    action,
    projectId: entity.projectId || entity.id,
    message,
  });
  s.revision++;
  return { state: s, entityId: entity.id, message };
}
export function seedState() {
  let s = emptyState();
  const act = (a, x) => {
    const out = applyAction(s, a, x);
    s = out.state;
    return out.entityId;
  };
  const p = act('project.save', {
    name: 'Kütüphane Sistemi',
    description:
      'Öğrencilerin kitap arama, ödünç alma ve iade işlemlerini yöneten örnek projenin kalite takibi.',
  });
  const e = act('epic.save', {
      projectId: p,
      title: 'Ödünç alma yönetimi',
      description: 'Kitap limitleri ve iade işlemleri',
      priority: 'high',
    }),
    e2 = act('epic.save', {
      projectId: p,
      title: 'Kitap kataloğu',
      description: 'Katalog arama ve sonuçlar',
      priority: 'medium',
    });
  const r1 = act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'En fazla üç kitap ödünç alma',
    description: 'Öğrenci başına eşzamanlı kitap sayısı sınırlandırılır.',
    criteria:
      'Üzerinde 3 kitap olan öğrencinin dördüncü isteği reddedilir. Aktif kitap sayısı 3 kalır.',
    priority: 'high',
  });
  const r2 = act('requirement.save', {
    projectId: p,
    epicId: e2,
    title: 'Kitap adına göre arama',
    description: 'Katalogdan isme göre kitap bulma.',
    criteria: 'Arama sözcüğünü içeren kitaplar listelenir. Sonuç yoksa açık bir mesaj gösterilir.',
    priority: 'medium',
  });
  const r3 = act('requirement.save', {
    projectId: p,
    epicId: e,
    title: 'Ödünç alınan kitabı iade etme',
    description: 'İade edilen kitap tekrar kullanılabilir olur.',
    criteria:
      'İade edilen kitap aktif ödünç listesinden çıkarılır ve kullanılabilir olarak işaretlenir.',
    priority: 'high',
  });
  const t1 = act('test.save', {
    projectId: p,
    requirementId: r1,
    title: 'Dördüncü kitap isteğini engelle',
    precondition: 'Üzerinde 3 kitap olan bir öğrenci ve ödünç alınabilir bir kitap hazır.',
    steps: [
      {
        action: 'Öğrenci hesabıyla giriş yap.',
        expected: 'Hesap açılır ve aktif 3 kitap görünür.',
      },
      {
        action: 'Dördüncü kitabı seçip Ödünç al düğmesine bas.',
        expected: 'İstek reddedilir; kitap sınırı uyarısı gösterilir.',
      },
      {
        action: 'Aktif ödünç listesini tekrar aç.',
        expected: 'Aktif kitap sayısı 3 olarak kalır.',
      },
    ],
  });
  const t2 = act('test.save', {
    projectId: p,
    requirementId: r2,
    title: 'Kitap adı aramasını doğrula',
    precondition: 'Katalogda Bilgisayar Ağları kitabı mevcut.',
    steps: [
      { action: 'Arama alanına Bilgisayar yaz.', expected: 'Metin arama alanında görünür.' },
      { action: 'Arama işlemini başlat.', expected: 'Bilgisayar Ağları sonuçlarda görünür.' },
    ],
  });
  act('test.save', {
    projectId: p,
    requirementId: r3,
    title: 'İade sonrası aktif listeyi kontrol et',
    precondition: 'Öğrencinin üzerinde bir kitap bulunuyor.',
    steps: [
      { action: 'Aktif ödünç listesinden kitabı seç.', expected: 'Kitap ayrıntıları görünür.' },
      { action: 'İade et düğmesine bas.', expected: 'Kitap aktif listeden çıkarılır.' },
    ],
  });
  const sp = act('sprint.save', {
    projectId: p,
    name: 'Sprint 1',
    goal: 'Ödünç alma ve katalog akışlarını doğrula',
    start: '2026-12-11',
    end: '2026-12-25',
    state: 'active',
    requirementIds: [r1, r2, r3],
  });
  let run = act('run.start', { testId: t1, sprintId: sp, tester: 'Örnek QA' });
  ['pass', 'fail', 'pass'].forEach((result, index) =>
    act('run.step', {
      id: run,
      index,
      result,
      actual: index === 1 ? 'Limit uyarısı görünmedi; işlem reddedildi ancak mesaj eksik.' : '',
    }),
  );
  act('run.finish', { id: run, note: 'Örnek geçmiş kayıt: limit uyarısı düzeltilmeli.' });
  run = act('run.start', { testId: t2, sprintId: sp, tester: 'Örnek QA' });
  [0, 1].forEach((index) =>
    act('run.step', { id: run, index, result: 'pass', actual: 'Beklenen sonuç gözlendi.' }),
  );
  act('run.finish', { id: run, note: 'Örnek geçmiş kayıt: arama başarılı.' });
  return s;
}
