import { initLanguage, language, locale, tr, count, message } from './i18n.mjs';
let session,
  teamData = null;
const roleNames = () => ({
  admin: tr('Çalışma alanı yöneticisi'),
  pm: tr('Proje yöneticisi'),
  ba: tr('İş analisti'),
  qa: tr('QA analisti'),
});
const currentRole = () => (state?.user?.isAdmin ? 'admin' : state?.memberships?.[projectId]);
function can(action) {
  const role = currentRole();
  if (role === 'admin') return true;
  if (role === 'pm') return /^(project|epic|sprint)\./.test(action) || action === 'member.save';
  if (role === 'ba') return action === 'requirement.save';
  if (role === 'qa') return /^(test|run)\./.test(action);
  return false;
}
function buttonAllowed(action) {
  if (action === 'new-project') return Boolean(state?.user?.canCreateProjects);
  const direct = {
    'new-requirement-for': 'requirement.save',
    'new-test-for': 'test.save',
    'start-test': 'run.start',
    'save-step': 'run.step',
    'finish-run': 'run.finish',
    'copy-test': 'test.copy',
    'new-user': 'user.create',
    'new-member': 'member.save',
    'user-status': 'user.status',
  };
  if (action === 'new-user' || action === 'user-status') return Boolean(state?.user?.isAdmin);
  if (direct[action]) return can(direct[action]);
  const match = action.match(/^(new|edit|archive)-(project|epic|requirement|test|sprint|run)$/);
  if (match)
    return can(
      match[2] + '.' + (match[1] === 'archive' ? 'archive' : match[2] === 'run' ? 'start' : 'save'),
    );
  return true;
}
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': session?.csrf || '',
      ...options.headers,
    },
  });
  const data = await response.json();
  if (response.status === 401) {
    location.replace('/login');
    throw Error(tr('Oturum sona erdi.'));
  }
  if (!response.ok) throw Error(message(data.error) || tr('İşlem tamamlanamadı.'));
  return data;
}
let state,
  projectId,
  sprintId,
  page = 'tree',
  selectedReq = null,
  selectedRun = null,
  compareTest = null;
let reqFilter = { search: '', epic: '', status: '' },
  editorKind = '',
  editorId = null,
  toastTimer,
  mutating = false;
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const statusText = () => ({
  waiting: tr('Test bekliyor'),
  pass: tr('Doğrulandı'),
  fail: tr('Başarısız'),
  planned: tr('Planlandı'),
  active: tr('Aktif'),
  completed: tr('Tamamlandı'),
  running: tr('Devam ediyor'),
  high: tr('Yüksek'),
  medium: tr('Orta'),
  low: tr('Düşük'),
});
const badge = (value, test = false) =>
  `<span class="badge ${esc(value)}">${test && value === 'pass' ? tr('Başarılı') : statusText()[value] || esc(value)}</span>`;
const btn = (label, action, id = '', cls = '') =>
  buttonAllowed(action)
    ? `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${label}</button>`
    : '';
const owned = (kind) => state[kind].filter((x) => x.projectId === projectId),
  find = (kind, id) => state[kind].find((x) => x.id === id),
  project = () => find('projects', projectId),
  sprint = () => find('sprints', sprintId);
const when = (x) =>
  x
    ? new Date(x).toLocaleString(locale(), {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';
const reqStatus = (id) =>
  (state.boards[sprintId] || []).find((x) => x.id === id)?.status || 'waiting';
const heading = (eyebrow, title, sub, actions = '') =>
  `<div class="page-heading"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="actions">${actions}</div></div>`;
const empty = (title, sub = '') => `<div class="empty"><h3>${esc(title)}</h3>${esc(sub)}</div>`;
function notify(message, error = false) {
  $('toast').textContent = message;
  $('toast').className = error ? 'error' : '';
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 6000);
}
async function refresh(renderNow = true) {
  const r = await fetch('/api/state');
  if (r.status === 401) {
    location.replace('/login');
    throw Error(tr('Oturum sona erdi.'));
  }
  if (!r.ok) throw Error(tr('Sunucuya ulaşılamadı.'));
  state = await r.json();
  if (!projectId || !project()) {
    let recent;
    try {
      recent = localStorage.getItem('testdesk.project.' + state.user.id);
    } catch {
      /* Storage may be disabled. */
    }
    projectId =
      state.projects.find((p) => p.id === recent)?.id ||
      state.projects.findLast((p) => !p.archived)?.id ||
      state.projects[0]?.id;
  }
  if (!sprint() || sprint().projectId !== projectId)
    sprintId = owned('sprints').find((x) => x.state === 'active')?.id || owned('sprints')[0]?.id;
  if (renderNow) render();
}
async function act(action, input) {
  mutating = true;
  try {
    const r = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf },
      body: JSON.stringify({ action, input, revision: state.revision }),
    });
    const data = await r.json();
    if (r.status === 401) {
      location.replace('/login');
      throw Error(tr('Oturum sona erdi.'));
    }
    if (!r.ok) {
      if (r.status === 409) await refresh(false);
      throw Error(message(data.error));
    }
    await refresh(false);
    notify(message(data.message));
    return data;
  } finally {
    mutating = false;
  }
}
const menus = () => [
  ['history', '◷', tr('Geçmiş')],
  ['team', '♧', tr('Ekip')],
];
function sprintSelect(options = owned('sprints')) {
  if (!options.length) {
    const message =
      page === 'requirements' && reqFilter.epic ? tr('Bağlı sprint yok') : tr('Henüz sprint yok');
    return `<label>Sprint<select id="sprint-select" disabled><option value="">${message}</option></select></label>`;
  }
  return `<label>Sprint<select id="sprint-select">${options
    .map(
      (s) =>
        `<option value="${s.id}" ${s.id === sprintId ? 'selected' : ''}>${esc(s.name)} · ${statusText()[s.state]}</option>`,
    )
    .join('')}</select></label>`;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && mapWide && !document.querySelector('dialog[open]'))
    document.querySelector('.map-wide [data-action="map-wide"]')?.click();
});
function bindMapPan(area) {
  let drag;
  area.addEventListener('pointerdown', (e) => {
    if (
      e.pointerType !== 'mouse' ||
      e.button !== 0 ||
      e.target.closest('button,.map-card') ||
      (e.offsetX >= area.clientWidth && e.target === area) ||
      (e.offsetY >= area.clientHeight && e.target === area)
    )
      return;
    area.setPointerCapture(e.pointerId);
    drag = { x: e.clientX + area.scrollLeft, y: e.clientY + area.scrollTop };
    area.classList.add('panning');
  });
  area.addEventListener('pointermove', (e) => {
    if (drag) area.scrollTo(drag.x - e.clientX, drag.y - e.clientY);
  });
  area.addEventListener('lostpointercapture', () => {
    drag = null;
    area.classList.remove('panning');
  });
}
const mapPositions = new Map();
function render() {
  const previous = $('map-area');
  if (previous)
    mapPositions.set(previous.dataset.project, {
      x: previous.scrollLeft,
      y: previous.scrollTop,
      zoom: $('map-canvas').style.zoom || '1',
    });
  if (project()) {
    try {
      localStorage.setItem('testdesk.project.' + state.user.id, projectId);
    } catch {
      /* Storage may be disabled. */
    }
  }
  $('account-name').textContent = state.user.name;
  $('account-avatar').textContent = state.user.name
    .split(' ')
    .map((x) => x[0])
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase(locale());
  $('account-type').textContent = state.user.isAdmin ? tr('Yönetici') : tr('Ekip üyesi');
  $('current-role').textContent = roleNames()[currentRole()] || tr('Henüz proje atanmamış');
  document.querySelector('.create-project').hidden = !state.user.canCreateProjects || !project();
  $('back-tree').hidden = page === 'tree';
  $('project').hidden = !project();

  $('project').innerHTML = state.projects
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === projectId ? 'selected' : ''}>${esc(p.name)}${p.archived ? ' ' + tr('· Arşiv') : ''}</option>`,
    )
    .join('');
  $('navigation').innerHTML = menus()
    .map(
      ([key, icon, label]) =>
        `<button type="button" data-page="${key}" class="${page === key ? 'active' : ''}" ${page === key ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</button>`,
    )
    .join('');
  const views = {
    dashboard: dashboard,
    tree: projectTree,
    requirements: requirements,
    tests: tests,
    sprints: sprints,
    runs: runs,
    history: history,
    projects: projects,
    requirement: requirement,
    run: runView,
    compare: comparison,
    coverage: coverage,
    team: teamView,
  };
  if (!project() && page !== 'coverage' && page !== 'team') {
    $('content').innerHTML = heading(
      tr('Çalışma alanı'),
      state.user.isAdmin ? tr('İlk projenizi oluşturun') : tr('Ekibine katılmaya hazırsın'),
      state.user.isAdmin
        ? tr('İlk projeni oluştur, ekibini davet et ve çalışmaya başla.')
        : tr('Yöneticin seni bir projeye eklediğinde çalışma alanın burada görünecek.'),
      btn(tr('Proje oluştur'), 'new-project', '', 'primary'),
    );
    return;
  }
  $('content').innerHTML =
    (project()?.archived
      ? `<div class="archive-banner">${tr('Bu proje arşivde. Kayıtları inceleyebilirsin; değişiklik için Proje ve epicler bölümünden geri aç.')}</div>`
      : '') + (views[page] || dashboard)();
  const mapArea = $('map-area');
  if (mapArea) bindMapPan(mapArea);
  const saved = mapPositions.get(treeKey());
  if (mapArea && saved) {
    $('map-canvas').style.zoom = saved.zoom;
    $('map-level').textContent = Math.round(Number(saved.zoom) * 100) + '%';
    mapArea.scrollTo(saved.x, saved.y);
  } else if (mapArea) {
    const focus =
      mapArea.querySelector('.map-sprint.active') ||
      mapArea.querySelector('.map-epic:has([aria-expanded="true"])') ||
      mapArea.querySelector('.map-root');
    mapArea.scrollTop =
      focus.getBoundingClientRect().top -
      mapArea.getBoundingClientRect().top +
      (focus.offsetHeight - mapArea.clientHeight) / 2;
  }
  if ($('board-progress')) {
    const rows = state.boards[sprintId] || [];
    $('board-progress').style.width =
      (rows.length ? (rows.filter((x) => x.status === 'pass').length / rows.length) * 100 : 0) +
      '%';
  }
}
function dashboard() {
  if (!owned('sprints').length)
    return (
      heading(
        tr('Başlangıç'),
        project().name,
        tr('Birkaç küçük adımla ekibinin çalışma alanını hazırla.'),
      ) +
      `<div class="onboarding"><article><span class="step-index">${tr('01 / PLANLA')}</span><h2>${tr('Çerçeveyi belirle')}</h2><p>${tr('Projeyi epiklere ayır. Ardından neyin yapılacağını kabul kriterleriyle tanımla.')}</p>${btn(tr('Proje ve epicler'), 'goto-projects')}</article><article><span class="step-index">${tr('02 / TASARLA')}</span><h2>${tr('Testlerini hazırla')}</h2><p>${tr('Gereksinimleri test senaryolarına bağla. İşlemleri ve beklenen sonuçları yaz.')}</p>${btn(tr('Gereksinimler'), 'goto-requirements')}</article><article><span class="step-index">${tr('03 / BAŞLA')}</span><h2>${tr('İlk sprintini aç')}</h2><p>${tr('Kapsamı belirle ve sprinti aktifleştir. Sonuçlar burada görünmeye başlayacak.')}</p>${btn(tr('Sprint oluştur'), 'new-sprint', '', 'primary')}</article></div>`
    );

  const rows = state.boards[sprintId] || [],
    passed = rows.filter((x) => x.status === 'pass').length,
    failed = rows.filter((x) => x.status === 'fail').length;
  return (
    heading(
      tr('Canlı kalite görünümü'),
      sprint()?.name || tr('İlk sprintini oluştur'),
      sprint()?.goal || tr('Gereksinimleri bir sprinte ekleyerek kalite durumlarını takip et.'),
      btn(tr('Test çalıştır'), 'new-run', '', 'primary'),
    ) +
    `<div class="toolbar">${sprintSelect()}<span class="role">${tr('PM · İş analisti · QA')}</span></div>` +
    `<div class="metrics"><div class="metric"><span>${tr('Sprint kapsamı')}</span><strong>${rows.length}</strong><small>${tr('Gereksinim')}</small></div><div class="metric"><span>${tr('Doğrulanan')}</span><strong class="good">${passed}</strong><small>${tr('Bütün güncel testleri başarılı')}</small></div><div class="metric"><span>${tr('Başarısız')}</span><strong class="bad">${failed}</strong><small>${tr('En az bir başarısız test')}</small></div><div class="metric"><span>${tr('Test bekleyen')}</span><strong>${rows.length - passed - failed}</strong><small>${tr('Henüz doğrulanmamış gereksinim')}</small></div></div><div class="progress-text"><span>${tr('Gereksinim doğrulama oranı')}</span><span>${rows.length ? Math.round((passed / rows.length) * 100) : 0}%</span></div><div class="progress"><div id="board-progress"></div></div><div class="board">${[
      'waiting',
      'fail',
      'pass',
    ]
      .map(
        (status) =>
          `<section class="board-column"><h3>${statusText()[status]} <span class="board-count">${rows.filter((r) => r.status === status).length}</span></h3>${
            rows
              .filter((r) => r.status === status)
              .map(
                (r) =>
                  `<article class="req-card"><div class="meta"><span class="code">${r.code}</span>${badge(r.priority)}</div><h3>${esc(r.title)}</h3><p>${esc(find('epics', r.epicId)?.title)} · ${count(r.testCount, 'bağlı test')}</p>${btn(tr('Gereksinimi aç'), 'open-req', r.id, 'small')}</article>`,
              )
              .join('') || `<div class="empty">${tr('Bu durumda kayıt yok.')}</div>`
          }</section>`,
      )
      .join(
        '',
      )}</div><section class="panel" style="margin-top:20px"><div class="panel-heading"><h2>${tr('Son test çalıştırmaları')}</h2>${btn(tr('Tümünü gör'), 'page-runs', '', 'ghost')}</div>${runTable(owned('runs').slice(-4).reverse())}</section>`
  );
}
function reqTable(rows) {
  return rows.length
    ? `<div class="table-wrap"><table><thead><tr><th>${tr('Gereksinim')}</th><th>Epic</th><th>${tr('Öncelik')}</th><th>${tr('Seçili sprint')}</th><th>${tr('Bağlı test')}</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="code">${r.code} · v${r.version}</span><strong>${btn(esc(r.title), 'open-req', r.id, 'table-title')}</strong></td><td>${esc(find('epics', r.epicId)?.title)}</td><td>${badge(r.priority)}</td><td>${sprint()?.requirementIds.includes(r.id) ? badge(reqStatus(r.id)) : `<span class="muted">${tr('Kapsam dışında')}</span>`}</td><td>${owned('tests').filter((t) => t.requirementId === r.id && !t.archived).length}</td><td>${btn(tr('Düzenle'), 'edit-requirement', r.id, 'small')}</td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('Gereksinim bulunamadı'), tr('Yeni bir gereksinim ekle veya filtreleri değiştir.'));
}
function readRequirementFilters() {
  reqFilter = {
    search: $('req-search').value,
    epic: $('req-epic').value,
    status: $('req-status').value,
  };
}
function requirements() {
  const requirements = owned('requirements').filter(
    (r) => !reqFilter.epic || r.epicId === reqFilter.epic,
  );
  const ids = new Set(requirements.map((r) => r.id));
  const options = owned('sprints').filter(
    (s) => !reqFilter.epic || s.requirementIds.some((id) => ids.has(id)),
  );
  if (options.length && !options.some((s) => s.id === sprintId)) {
    sprintId = (options.find((s) => s.state === 'active') || options[0]).id;
  }
  const rows = requirements.filter(
    (r) =>
      (!reqFilter.search ||
        `${r.title} ${r.code} ${r.criteria}`
          .toLocaleLowerCase(locale())
          .includes(reqFilter.search.toLocaleLowerCase(locale()))) &&
      (!reqFilter.status ||
        (sprint()?.requirementIds.includes(r.id) && reqStatus(r.id) === reqFilter.status)),
  );
  return (
    heading(
      tr('İş analisti'),
      tr('Gereksinimler'),
      tr(
        'Her gereksinim bir epic altında tanımlanır; kabul kriterleri testlerin neyi doğrulayacağını belirler.',
      ),
      btn(tr('Gereksinim ekle'), 'new-requirement', '', 'primary'),
    ) +
    `<div class="toolbar"><label class="search">${tr('Ara')}<input id="req-search" value="${esc(reqFilter.search)}" placeholder="${tr('Başlık, kod veya kabul kriteri')}"></label><label>Epic<select id="req-epic"><option value="">${tr('Tüm epicler')}</option>${owned(
      'epics',
    )
      .map(
        (e) =>
          `<option value="${e.id}" ${reqFilter.epic === e.id ? 'selected' : ''}>${esc(e.title)}</option>`,
      )
      .join(
        '',
      )}</select></label><label>${tr('Durum')}<select id="req-status"><option value="">${tr('Tüm durumlar')}</option>${['waiting', 'fail', 'pass'].map((v) => `<option value="${v}" ${reqFilter.status === v ? 'selected' : ''}>${statusText()[v]}</option>`).join('')}</select></label>${sprintSelect(options)}${btn(tr('Filtrele'), 'filter-req')}</div><section class="panel">${reqTable(rows)}</section>`
  );
}
function requirement() {
  const r = find('requirements', selectedReq);
  if (!r) return empty(tr('Gereksinim bulunamadı'));
  const ts = owned('tests').filter((t) => t.requirementId === r.id);
  return (
    heading(
      `${r.code} · ${find('epics', r.epicId)?.title || ''}`,
      r.title,
      tr('Tanım, bağlı testler ve çalıştırma sonuçları aynı kayıtta.'),
      btn(tr('Düzenle'), 'edit-requirement', r.id) +
        btn(tr('Test ekle'), 'new-test-for', r.id, 'primary'),
    ) +
    `<div class="split"><section class="panel"><h2>${tr('Kabul kriterleri')}</h2><dl class="detail-list"><div><dt>${tr('Açıklama')}</dt><dd>${esc(r.description || '—')}</dd></div><div><dt>${tr('Kabul koşulları')}</dt><dd>${esc(r.criteria)}</dd></div></dl><div class="chips"><span>${tr('Tanım sürümü:')} ${r.version}</span><span>${tr('Öncelik:')} ${statusText()[r.priority]}</span></div></section><section class="panel"><h2>${tr('İzlenebilirlik')}</h2><dl class="detail-list"><div><dt>${tr('Proje')}</dt><dd>${esc(project().name)}</dd></div><div><dt>Epic</dt><dd>${esc(find('epics', r.epicId)?.title)}</dd></div><div><dt>${tr('Seçili sprint')}</dt><dd>${esc(sprint()?.name || tr('Yok'))} · ${sprint()?.requirementIds.includes(r.id) ? badge(reqStatus(r.id)) : tr('Kapsam dışında')}</dd></div></dl></section></div><section class="panel"><div class="panel-heading"><h2>${tr('Bağlı test senaryoları')}</h2></div>${testTable(ts)}</section><section class="panel"><h2>${tr('Bu gereksinimin çalıştırma geçmişi')}</h2>${runTable(
      owned('runs')
        .filter((x) => x.requirementId === r.id)
        .reverse(),
    )}</section>`
  );
}
function testTable(rows) {
  return rows.length
    ? `<div class="table-wrap"><table><thead><tr><th>${tr('Test senaryosu')}</th><th>${tr('Gereksinim')}</th><th>${tr('Adımlar')}</th><th>${tr('İşlemler')}</th></tr></thead><tbody>${rows.map((t) => `<tr><td><span class="code">${t.code} · v${t.version}${t.archived ? ' ' + tr('· ARŞİV') : ''}</span><strong>${esc(t.title)}</strong><small>${esc(t.precondition || tr('Ön koşul belirtilmedi'))}</small></td><td>${esc(find('requirements', t.requirementId)?.code)}<small>${esc(find('requirements', t.requirementId)?.title)}</small></td><td>${t.steps.length}</td><td><div class="actions">${btn(tr('Düzenle'), 'edit-test', t.id, 'small')}${btn(tr('Kopyala'), 'copy-test', t.id, 'small')}${btn(t.archived ? tr('Geri aç') : tr('Arşivle'), 'archive-test', t.id, 'small')}${!t.archived ? btn(tr('Çalıştır'), 'start-test', t.id, 'primary small') : ''}</div></td></tr>`).join('')}</tbody></table></div>`
    : empty(tr('Henüz test senaryosu yok'), tr('Gereksinime bağlı bir test oluştur.'));
}
function tests() {
  return (
    heading(
      tr('QA · Test tasarımı'),
      tr('Test senaryoları'),
      tr(
        'Beklenen sonuçları yaz, adımları sırala ve aynı senaryoyu her düzeltmeden sonra yeniden çalıştır.',
      ),
      btn(tr('Test senaryosu ekle'), 'new-test', '', 'primary'),
    ) + `<section class="panel">${testTable(owned('tests'))}</section>`
  );
}
function sprints() {
  return (
    heading(
      tr('Proje yöneticisi'),
      tr('Sprintler'),
      tr('Kapsamı seç, çalışma dönemini başlat ve tamamlanan dönemi kapat.'),
      btn(tr('Sprint oluştur'), 'new-sprint', '', 'primary'),
    ) +
    owned('sprints')
      .map(
        (sp) =>
          `<section class="panel sprint-card"><div><div class="actions"><h2>${esc(sp.name)}</h2>${badge(sp.state)}</div><p>${esc(sp.goal || tr('Sprint hedefi belirtilmedi'))}</p><div class="chips"><span>${esc(sp.start)} – ${esc(sp.end)}</span><span>${count(sp.requirementIds.length, 'gereksinim')}</span><span>${count(owned('runs').filter((r) => r.sprintId === sp.id).length, 'çalıştırma')}</span></div></div><div class="actions">${btn(tr('Kapsamı ve durumu düzenle'), 'edit-sprint', sp.id)}${btn(tr('Panoyu aç'), 'open-sprint', sp.id, 'primary')}</div></section>`,
      )
      .join('') +
    (owned('sprints').length ? '' : empty(tr('Henüz sprint yok')))
  );
}
function runTable(rows) {
  return rows.length
    ? `<div class="table-wrap"><table><thead><tr><th>${tr('Çalıştırma')}</th><th>${tr('Test / Gereksinim')}</th><th>${tr('Sprint ve zaman')}</th><th>${tr('Sonuç')}</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td><strong>#${r.number}</strong><small>${esc(r.tester)}</small>${badge(r.state)}</td><td><strong>${esc(r.testCode)} · ${esc(r.testTitle)}</strong><small>${esc(r.requirementCode)} · Test v${r.testVersion} ${tr('/ Gereksinim v')}${r.requirementVersion}</small></td><td>${esc(r.sprintName)}<small>${when(r.startedAt)}</small></td><td>${badge(state.runStatuses[r.id], true)}</td><td>${btn(r.state === 'running' ? tr('Devam et') : tr('Ayrıntı'), 'open-run', r.id, 'small')}</td></tr>`).join('')}</tbody></table></div>`
    : empty(
        tr('Henüz çalıştırma yok'),
        tr('Test çalıştır düğmesiyle yeni bir yürütme kaydı başlat.'),
      );
}
function runs() {
  return (
    heading(
      tr('QA · Test yürütme'),
      tr('Test çalıştırmaları'),
      tr(
        'Her deneme ayrı bir kayıt oluşturur. Tamamlanan sonuçlar değiştirilmez; yeniden denemek için yeni çalıştırma başlatılır.',
      ),
      btn(tr('Test çalıştır'), 'new-run', '', 'primary'),
    ) + `<section class="panel">${runTable(owned('runs').slice().reverse())}</section>`
  );
}
function evidenceList(run, index) {
  const files = state.evidence.filter((f) => f.runId === run.id && f.step === index);
  const writable =
    run.state === 'running' && can('run.step') && !project().archived && files.length < 3;
  if (!writable && !files.length) return '';
  return `<div class="proof"><strong>${tr('Kanıtlar ·')} ${files.length}/3</strong>${files.map((f) => `<a download href="/api/evidence?id=${esc(f.id)}">↓ ${esc(f.name)} · ${Math.ceil(f.size / 1024)} KB</a>`).join('')}
 ${writable ? `<label>${tr('Kanıt ekle')}<input type="file" data-step="${index}" data-run="${run.id}" accept=".png,.jpg,.jpeg,.pdf,.txt"></label><small>${tr('PNG, JPEG, PDF veya TXT · En fazla 5 MB. Seçilen dosya hemen yüklenir.')}</small>` : ''}</div>`;
}
let uploading = false;
async function uploadProof(input) {
  const file = input.files[0];
  if (!file || uploading) return;
  const runId = input.dataset.run,
    step = Number(input.dataset.step);
  if (file.size > 5 * 1024 * 1024 || !file.size) {
    input.value = '';
    return notify(tr('Boş olmayan, en fazla 5 MB boyutunda bir dosya seçin.'), true);
  }
  const block = input.closest('.proof');
  const note = block.querySelector('small');
  const params = new URLSearchParams({ run: runId, step, name: file.name });
  uploading = true;
  const controls = [
    ...document.querySelectorAll(
      '.proof input,[data-action="save-step"],[data-action="finish-run"]',
    ),
  ];
  controls.forEach((el) => (el.disabled = true));
  note.textContent = tr('Yükleniyor…');
  try {
    const result = await api('/api/evidence?' + params, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (result.revision === state.revision + 1) state.revision = result.revision;
    if (!state.evidence.some((f) => f.id === result.file.id)) state.evidence.push(result.file);
    if (block.isConnected) block.outerHTML = evidenceList(find('runs', runId), step);
    notify(tr('Kanıt eklendi.'));
  } catch (error) {
    note.textContent = error.message;
    input.value = '';
  } finally {
    controls.forEach((el) => (el.disabled = false));
    uploading = false;
  }
}
function runView() {
  const r = find('runs', selectedRun);
  if (!r) return empty(tr('Çalıştırma bulunamadı'));
  const finished = r.state === 'completed' || !can('run.step'),
    t = find('tests', r.testId),
    req = find('requirements', r.requirementId),
    stale = t?.version !== r.testVersion || req?.version !== r.requirementVersion;
  return (
    heading(
      `${tr('Çalıştırma #')}${r.number} · ${r.testCode} · ${r.sprintName}`,
      r.testTitle,
      `${r.tester} ${tr('· Başlangıç:')} ${when(r.startedAt)}`,
      btn(tr('Geçmişle karşılaştır'), 'compare-test', r.testId) +
        btn(tr('Yeniden çalıştır'), 'start-test', r.testId, 'primary'),
    ) +
    `<div class="actions" style="margin-bottom:18px">${badge(r.state)}${badge(state.runStatuses[r.id], true)}<span class="code">${r.requirementCode} · Test v${r.testVersion}</span></div>${stale ? `<div class="notice warning">${tr('Test veya gereksinim tanımı değişti. Bu tarihî kayıt korunur; güncel durum için yeni sürümün testi gerekir.')}</div>` : ''}<div class="notice">${tr('Bu ekran test edilen uygulamayı otomatik kullanmaz. QA adımı gerçek uygulamada uygular, gözlemini ve sonucu burada kaydeder.')}</div><section class="panel"><div class="panel-heading"><h2>${tr('Çalıştırma anındaki tanım')}</h2><span class="code">${esc(r.epicTitle)} / ${esc(r.requirementCode)}</span></div><dl class="detail-list"><div><dt>${tr('Gereksinim')}</dt><dd>${esc(r.requirementTitle)}</dd></div><div><dt>${tr('Kabul kriteri')}</dt><dd>${esc(r.criteria)}</dd></div><div><dt>${tr('Ön koşul')}</dt><dd>${esc(r.precondition || tr('Yok'))}</dd></div></dl></section><section aria-label="${tr('Test adımları')}">${r.steps
      .map(
        (s, i) =>
          `<article class="step"><div class="step-heading"><span class="step-number">${tr('ADIM')} ${i + 1}</span>${badge(r.results[i], true)}</div><h3>${esc(s.action)}</h3><div class="expected"><strong>${tr('Beklenen:')}</strong> ${esc(s.expected)}</div>${
            finished
              ? `<div class="step-results"><strong>${tr('Gözlenen:')}</strong> ${esc(r.actuals[i] || tr('Not girilmedi'))}</div>`
              : `<div class="step-fields"><label>${tr('Sonuç')}<select id="result-${i}">${[
                  ['waiting', tr('Çalıştırılmadı')],
                  ['pass', tr('Başarılı')],
                  ['fail', tr('Başarısız')],
                ]
                  .map(
                    ([v, l]) =>
                      `<option value="${v}" ${r.results[i] === v ? 'selected' : ''}>${l}</option>`,
                  )
                  .join(
                    '',
                  )}</select></label><label>${tr('Gözlenen sonuç')}<textarea id="actual-${i}" maxlength="1000" placeholder="${tr('Gerçekte ne oldu?')}">${esc(r.actuals[i])}</textarea></label>${btn(tr('Adımı kaydet'), 'save-step', i, 'primary')}</div>`
          }${evidenceList(r, i)}</article>`,
      )
      .join(
        '',
      )}</section>${r.state === 'completed' ? `<section class="completion ${state.runStatuses[r.id]}"><h2>${tr('Çalıştırma tamamlandı ·')} ${state.runStatuses[r.id] === 'pass' ? tr('Başarılı') : tr('Başarısız')}</h2><p>${when(r.finishedAt)} · ${esc(r.note || tr('Tamamlama notu yok.'))}</p><p>${tr('Bu kayıt salt okunurdur; yeni bir çalıştırma eski sonuçları değiştirmez.')}</p></section>` : !can('run.step') ? `<div class="notice">${tr('Bu çalıştırma devam ediyor. Sonuçları QA ekibi kaydeder.')}</div>` : `<section class="panel"><h2>${tr('Çalıştırmayı tamamla')}</h2><p class="help">${tr('Önce her adımı kaydet. Başarısız sonuçla da tamamlayabilirsin.')}</p><label style="margin-top:15px">${tr('Tamamlama notu')}<textarea id="finish-note" maxlength="2000" placeholder="${tr('Özet, hata kaydı veya gözlem')}"></textarea></label><div class="actions" style="margin-top:15px">${btn(tr('Çalıştırmayı tamamla'), 'finish-run', r.id, 'primary')}<span class="muted">${r.results.filter((x) => x !== 'waiting').length}/${r.steps.length} ${tr('adım kayıtlı')}</span></div></section>`}`
  );
}
function history() {
  const completed = owned('runs')
    .filter((r) => r.state === 'completed')
    .reverse();
  return (
    heading(
      tr('İzlenebilir sonuçlar'),
      tr('Geçmiş'),
      tr(
        'Test tanımı değişse bile eski çalıştırmanın adımları, beklenen sonuçları ve gözlemleri korunur.',
      ),
    ) +
    `<section class="panel"><div class="panel-heading"><h2>${tr('Tamamlanan çalıştırmalar')}</h2></div>${runTable(completed)}</section><section class="panel"><div class="panel-heading"><h2>${tr('İşlem günlüğü')}</h2><span class="muted">${tr('Son 40 işlem')}</span></div><div class="timeline">${owned(
      'events',
    )
      .slice(-40)
      .reverse()
      .map(
        (e) =>
          `<div class="event"><time>${when(e.at)}</time><span>${esc(message(e.message))}</span></div>`,
      )
      .join('')}</div></section>`
  );
}
function comparison() {
  const rows = owned('runs')
    .filter((r) => r.testId === compareTest && r.state === 'completed')
    .reverse();
  return (
    heading(
      tr('Test sonuçları'),
      tr('Çalıştırmaları karşılaştır'),
      tr('İki tamamlanmış çalıştırmayı seç; aynı testin geçmişteki ve sonraki sonuçlarını incele.'),
    ) +
    (rows.length
      ? `<div class="toolbar"><label>${tr('Sol çalıştırma')}<select id="compare-left">${rows.map((r) => `<option value="${r.id}">#${r.number} · ${when(r.finishedAt)}</option>`).join('')}</select></label><label>${tr('Sağ çalıştırma')}<select id="compare-right">${rows.map((r, i) => `<option value="${r.id}" ${i === Math.min(1, rows.length - 1) ? 'selected' : ''}>#${r.number} · ${when(r.finishedAt)}</option>`).join('')}</select></label>${btn(tr('Karşılaştır'), 'refresh-compare')}</div><div class="compare" id="comparison-results">${compareCard(rows[0])}${compareCard(rows[Math.min(1, rows.length - 1)])}</div>`
      : empty(tr('Önce bir çalıştırmayı tamamla')))
  );
}
function compareCard(r) {
  return `<section class="panel"><div class="panel-heading"><h2>${tr('Çalıştırma #')}${r.number}</h2>${badge(state.runStatuses[r.id], true)}</div><p class="help">${when(r.finishedAt)} · ${esc(r.tester)} · Test v${r.testVersion}</p><ol>${r.steps.map((s, i) => `<li>${esc(s.action)}<small>${tr('Beklenen:')} ${esc(s.expected)}</small>${badge(r.results[i], true)}<small>${tr('Gözlenen:')} ${esc(r.actuals[i] || '—')}</small></li>`).join('')}</ol><p class="help">${esc(r.note || tr('Not yok'))}</p></section>`;
}
const treeViews = new Map();
let treeMode = 'sprint';
let mapWide = false;
const treeKey = () => projectId + ':' + treeMode;
function projectTree() {
  const epics = owned('epics'),
    reqs = owned('requirements'),
    tests = owned('tests'),
    runs = owned('runs');
  const history = new Map();
  for (const run of runs) {
    if (!history.has(run.testId)) history.set(run.testId, []);
    history.get(run.testId).push(run);
  }
  const sprints = owned('sprints').sort((a, b) => a.start.localeCompare(b.start));
  const grouped = treeMode === 'sprint';
  const active = sprints.find((s) => s.state === 'active');
  const assigned = new Set(sprints.flatMap((s) => s.requirementIds));
  const groups = sprints.map((s) => ({ ...s, ids: new Set(s.requirementIds) }));
  if (
    reqs.some((r) => !assigned.has(r.id)) ||
    epics.some((e) => !reqs.some((r) => r.epicId === e.id))
  ) {
    groups.push({
      id: 'backlog',
      name: tr('Sprinte atanmayanlar'),
      ids: new Set(reqs.filter((r) => !assigned.has(r.id)).map((r) => r.id)),
    });
  }
  const startGroup =
    groups.find((g) => g.id === active?.id) || groups.find((g) => g.ids.size) || groups[0];
  const focus = tests
    .filter((t) => !t.archived && (!startGroup || startGroup.ids.has(t.requirementId)))
    .sort((a, b) => (history.get(b.id)?.length || 0) - (history.get(a.id)?.length || 0))[0];
  const req =
    reqs.find((r) => r.id === focus?.requirementId) ||
    reqs.find((r) => startGroup?.ids.has(r.id)) ||
    reqs[0];
  const key = treeKey();
  if (!treeViews.has(key))
    treeViews.set(
      key,
      new Set(
        grouped
          ? [startGroup?.id, startGroup?.id + '/' + req?.epicId]
          : [req?.epicId, req?.id, focus?.id],
      ),
    );
  const open = treeViews.get(key);
  const emptyCounts = () => ({ pass: 0, fail: 0, waiting: 0 });
  const totals = emptyCounts();
  const countBadges = (counts) =>
    `<span class="test-counts"><span class="pass"><b>${counts.pass}</b> ${tr('Başarılı')}</span><span class="fail"><b>${counts.fail}</b> ${tr('Başarısız')}</span><span class="waiting"><b>${counts.waiting}</b> ${tr('Bekliyor')}</span></span>`;
  function statusFor(t, past) {
    const last = past.findLast(
      (r) =>
        r.testVersion === t.version &&
        r.requirementVersion === find('requirements', t.requirementId)?.version,
    );
    return last ? state.runStatuses[last.id] : 'waiting';
  }
  for (const t of tests) if (!t.archived) totals[statusFor(t, history.get(t.id) || [])]++;
  function branch(item, kind, label, children, action, group, subtitle = '') {
    const path = group ? group.id + '/' + item.id : item.id;
    const expanded = open.has(path);
    const toggle = children
      ? `<button type="button" class="map-toggle" data-action="map-toggle" data-id="${path}" aria-label="${esc(item.code)} ${tr('dalları')}" aria-expanded="${expanded}">${expanded ? '−' : '+'}</button>`
      : '';
    const body = `<span class="map-meta"><b>${esc(item.code)}</b>${label}</span><span class="map-title">${esc(item.title)}</span>${subtitle}`;
    return `<li><div class="map-card ${kind}" data-scope="${group?.id || ''}">${action ? btn(body, action, item.id, 'map-face') : '<div class="map-face">' + body + '</div>'}${toggle}</div>${children ? '<ul ' + (expanded ? '' : 'hidden') + '>' + children + '</ul>' : ''}</li>`;
  }
  function testNode(t, group, counts) {
    const past = (history.get(t.id) || []).filter((r) => !group || r.sprintId === group.id);
    const status = statusFor(t, past);
    if (!t.archived) counts[status]++;
    return branch(
      t,
      'map-test',
      t.archived ? tr('Arşiv') : badge(status, true),
      past
        .map(
          (r) =>
            `<li>${btn('<span class="map-meta"><b>#' + r.number + '</b>' + badge(state.runStatuses[r.id], true) + '</span><span class="map-title">' + esc(r.tester) + '</span>', 'open-run', r.id, 'map-card map-run')}</li>`,
        )
        .join(''),
      'map-test',
      group,
    );
  }
  function reqNode(r, group, epicCounts) {
    const children = tests.filter((t) => t.requirementId === r.id);
    const counts = emptyCounts();
    const nodes = children.map((t) => testNode(t, group, counts)).join('');
    for (const status of Object.keys(counts)) epicCounts[status] += counts[status];
    return branch(
      r,
      'map-req',
      count(counts.pass + counts.fail + counts.waiting, 'test'),
      nodes,
      'map-req',
      group,
      countBadges(counts),
    );
  }
  function epicNodes(group) {
    return epics
      .map((e) => {
        const all = reqs.filter((r) => r.epicId === e.id);
        const children = all.filter((r) => !group || group.ids.has(r.id));
        if (group && !children.length && (group.id !== 'backlog' || all.length)) return '';
        const counts = emptyCounts();
        const nodes = children.map((r) => reqNode(r, group, counts)).join('');
        if (group) for (const status of Object.keys(counts)) group.counts[status] += counts[status];
        return branch(
          e,
          'map-epic',
          e.archived ? tr('Arşiv') : count(children.length, 'gereksinim'),
          nodes,
          'map-epic',
          group,
          countBadges(counts),
        );
      })
      .join('');
  }
  function sprintNode(g) {
    g.counts = emptyCounts();
    const children = epicNodes(g);
    const counts = countBadges(g.counts);
    if (g.id === 'backlog')
      return branch(
        { ...g, code: tr('PLAN DIŞI'), title: g.name },
        'map-sprint backlog',
        '',
        children,
        null,
      );
    const parts = g.name.match(/^(Sprint\s+\d+)\s*[—–:-]\s*(.+)$/i);
    const date = (d) =>
      new Date(d + 'T12:00:00').toLocaleDateString(locale(), {
        day: 'numeric',
        month: 'short',
        year: '2-digit',
      });
    return branch(
      { ...g, code: parts?.[1] || 'Sprint', title: parts?.[2] || g.name },
      'map-sprint ' + g.state,
      badge(g.state),
      children,
      'open-sprint',
      null,
      `<span class="map-dates">${date(g.start)} – ${date(g.end)}</span>${counts}`,
    );
  }
  const branches = grouped ? groups.map(sprintNode).join('') : epicNodes();
  const links = [
    ['projects', count(epics.length, 'epic')],
    ['requirements', count(reqs.length, 'gereksinim')],
    ['tests', count(tests.length, 'test')],
    ['sprints', count(owned('sprints').length, 'sprint')],
    ['runs', count(runs.length, 'çalıştırma')],
    ['dashboard', tr('Sprint panosu ↗')],
  ];
  return (
    `<div class="page-heading tree-heading"><div><div class="eyebrow">${tr('Proje ağacı')}</div><h1>${esc(project().name)}</h1><div class="tree-links">${links.map(([key, label]) => `<button type="button" data-page="${key}">${label}</button>`).join('')}</div></div></div>` +
    `<section class="panel project-tree ${mapWide ? 'map-wide' : ''}"><div class="map-bar"><div class="tree-modes" role="group" aria-label="${tr('Ağacı grupla')}"><button data-action="tree-mode" data-id="sprint" aria-pressed="${grouped}">${tr('Sprintlere göre')}</button><button data-action="tree-mode" data-id="epic" aria-pressed="${!grouped}">${tr('Epic’lere göre')}</button></div><div><span class="map-total">${tr('Proje geneli')}</span>${['pass', 'fail', 'waiting'].map((k) => `<span class="badge ${k}">${totals[k]} ${k === 'pass' ? tr('başarılı') : k === 'fail' ? tr('başarısız') : tr('bekliyor')}</span>`).join('')}</div><div class="actions">${btn(tr('Tümünü aç'), 'tree-expand')}${btn(tr('Daralt'), 'tree-collapse')}</div><div><button type="button" data-action="map-out" aria-label="${tr('Uzaklaştır')}">−</button><output id="map-level">100%</output><button type="button" data-action="map-in" aria-label="${tr('Yakınlaştır')}">+</button>${btn(tr('Sığdır'), 'map-fit')}<button type="button" data-action="map-wide" aria-pressed="${mapWide}">${mapWide ? tr('↙ Küçült') : tr('⛶ Tam ekran')}</button></div></div>
 ${branches ? `<div class="map-area" id="map-area" data-project="${treeKey()}" tabindex="0" role="region" aria-label="${tr('Proje ağacı')}"><div id="map-canvas"><button type="button" data-page="projects" class="map-card map-root"><span>${tr('PROJE ↗')}</span>${esc(project().name)}</button><ul>${branches}</ul></div></div>` : empty(tr('Henüz epic yok')) + '<div class="actions tree-empty">' + btn(tr('Epic ekle'), 'new-epic', '', 'primary') + '</div>'}
 <p class="map-hint">${grouped ? tr('Sprint kartına tıklayarak panoyu aç. Her dal yalnızca o sprintin test sonuçlarını gösterir.') : tr('Kartlara tıklayarak ayrıntıları aç.')} ${tr('Dalları + ve − ile açıp kapat.')}</p></section><dialog id="map-detail"></dialog>`
  );
}
function mapDetail(kind, id, scopeId) {
  const item = find(
    { 'map-epic': 'epics', 'map-req': 'requirements', 'map-test': 'tests' }[kind],
    id,
  );
  const dialog = $('map-detail');
  dialog.dataset.scope = scopeId || '';
  const writable = !project().archived;
  const actions = [];
  let body = '';
  const scope = (ids) =>
    owned('sprints')
      .filter((s) => s.requirementIds.some((k) => ids.includes(k)))
      .map((s) => btn(esc(s.name), 'open-sprint', s.id, 'small'))
      .join('');
  if (kind === 'map-epic') {
    const reqs = owned('requirements').filter((r) => r.epicId === id);
    if (writable && !item.archived)
      actions.push(btn(tr('Gereksinim ekle'), 'new-requirement-for', id, 'primary'));
    actions.push(btn(tr('Gereksinimleri aç'), 'epic-requirements', id));
    if (writable)
      actions.push(
        btn(tr('Düzenle'), 'edit-epic', id),
        btn(item.archived ? tr('Geri aç') : tr('Arşivle'), 'archive-epic', id),
      );
    body = `<p>${esc(item.description)} ${badge(item.priority)}</p><h3>${tr('Bağlı sprintler')}</h3><div class="actions">${scope(reqs.map((r) => r.id)) || tr('Bağlı sprint yok')}</div>`;
  } else if (kind === 'map-req') {
    actions.push(btn(tr('Gereksinimi aç'), 'open-req', id, 'primary'));
    if (writable)
      actions.push(
        btn(tr('Test ekle'), 'new-test-for', id),
        btn(tr('Düzenle'), 'edit-requirement', id),
      );
    body = `<h3>${tr('Kabul kriterleri')}</h3><p>${esc(item.criteria)}</p><h3>${tr('Bağlı sprintler')}</h3><div class="actions">${scope([id]) || tr('Bağlı sprint yok')}</div>`;
  } else {
    const past = owned('runs')
      .filter((r) => r.testId === id && (!scopeId || scopeId === r.sprintId))
      .reverse();
    const running = past.find((r) => r.state === 'running');
    const active = owned('sprints').some(
      (s) =>
        (!scopeId || s.id === scopeId) &&
        s.state === 'active' &&
        s.requirementIds.includes(item.requirementId),
    );
    if (writable) {
      if (running) actions.push(btn(tr('Çalıştırmaya dön'), 'open-run', running.id, 'primary'));
      else if (!item.archived && active)
        actions.push(btn(tr('Çalıştır'), 'start-test', id, 'primary'));
      actions.push(
        btn(tr('Düzenle'), 'edit-test', id),
        btn(tr('Kopyala'), 'copy-test', id),
        btn(item.archived ? tr('Geri aç') : tr('Arşivle'), 'archive-test', id),
      );
    }
    body = `${!active && !item.archived ? `<p class="help">${tr('Bu dalda test başlatmak için gereksinimin aktif bir sprintte olması gerekiyor.')}</p>` : ''}<p>${tr('Ön koşul ·')} ${esc(item.precondition || tr('Yok'))}</p><ol>${item.steps.map((s) => `<li>${esc(s.action)}<small>${tr('Beklenen ·')} ${esc(s.expected)}</small></li>`).join('')}</ol><h3>${tr('Çalıştırmalar')}</h3>${runTable(past)}`;
  }
  dialog.innerHTML = `<div class="panel-heading"><h2>${esc(item.code)} · ${esc(item.title)}</h2>${btn(tr('Kapat'), 'map-close')}</div><div class="actions">${actions.join('')}</div>${body}`;
  dialog.showModal();
}
function projects() {
  return (
    heading(
      tr('Proje yöneticisi'),
      project()?.name || tr('Projeler'),
      tr('Proje ve epicleri düzenle, önceliklendir veya arşivle. Arşivleme geçmişi silmez.'),
      btn(tr('Projeyi düzenle'), 'edit-project', projectId) +
        btn(
          project()?.archived ? tr('Projeyi geri aç') : tr('Projeyi arşivle'),
          'archive-project',
          projectId,
        ) +
        btn(tr('Epic ekle'), 'new-epic', '', 'primary'),
    ) +
    `<section class="panel"><h2>${tr('Proje açıklaması')}</h2><p style="margin-top:10px">${esc(project()?.description || tr('Açıklama yok.'))}</p></section><section class="panel"><div class="panel-heading"><h2>${tr('Epicler')}</h2></div><div class="table-wrap"><table><thead><tr><th>Epic</th><th>${tr('Öncelik')}</th><th>${tr('Gereksinim')}</th><th></th></tr></thead><tbody>${owned(
      'epics',
    )
      .map(
        (e) =>
          `<tr><td><span class="code">${e.code}${e.archived ? ' ' + tr('· ARŞİV') : ''}</span><strong>${esc(e.title)}</strong><small>${esc(e.description)}</small></td><td>${badge(e.priority)}</td><td>${owned('requirements').filter((r) => r.epicId === e.id).length}</td><td><div class="actions">${btn(tr('Düzenle'), 'edit-epic', e.id, 'small')}${btn(e.archived ? tr('Geri aç') : tr('Arşivle'), 'archive-epic', e.id, 'small')}</div></td></tr>`,
      )
      .join('')}</tbody></table></div></section>`
  );
}
function coverage() {
  return (
    heading(
      tr('Kaynak: TermProject.pptx'),
      tr('Kapsam ve sınırlar'),
      tr(
        'Slaytta FR-01–24 tek tek açıklanmıyor. Bu uygulama, slaytta açıkça listelenen zorunlu işlev gruplarını uygular.',
      ),
    ) +
    `<section class="panel">${[
      [
        'FR-01–04',
        tr('Proje ve epic'),
        tr(
          'Proje oluşturma, düzenleme, arşivleme / geri açma; epic oluşturma, düzenleme, arşivleme ve öncelik.',
        ),
      ],
      [
        'FR-05–08',
        tr('Gereksinimler'),
        tr(
          'Epic altında tanım, kabul kriterleri, düzenleme, arama ve epic/durum filtresi, bağlı testler.',
        ),
      ],
      [
        'FR-09–13',
        tr('Test senaryoları'),
        tr(
          'Gereksinime bağlama; adım ve beklenen sonuç ekleme, düzenleme, sıralama; sonuçsuz kopyalama.',
        ),
      ],
      [
        'FR-14–17',
        tr('Sprintler'),
        tr(
          'Oluşturma, tarih ve hedef, gereksinim ekleme/çıkarma; Planlandı / Aktif / Tamamlandı durumları.',
        ),
      ],
      [
        'FR-18–24',
        tr('Yürütme ve canlı durum'),
        tr(
          'Ayrı test çalıştırmaları, adım sonuçları, otomatik durum hesabı, otomatik yenilenen canlı pano, değiştirilemeyen tamamlanmış geçmiş ve karşılaştırma.',
        ),
      ],
    ]
      .map(
        ([code, title, desc]) =>
          `<div class="coverage-row"><strong>${code}<small>${title}</small></strong><div>${desc}</div></div>`,
      )
      .join(
        '',
      )}</section><section class="panel"><h2>${tr('Durum hesaplama kuralları')}</h2><div class="detail-list" style="margin-top:15px"><p>${tr('Her sprintte, test ve gereksinimin güncel sürümüne ait en son çalıştırma esas alınır. Başarısız bir adım anında başarısızlık üretir. Bütün adımlar başarılıysa sonuç anında başarılı olur; Tamamla düğmesi kaydı değişikliğe kapatır.')}</p><p>${tr('Testi olmayan gereksinim doğrulanmış sayılmaz. Test veya kabul kriteri değişince eski kayıtlar korunur; yeni tanım için tekrar test gerekir.')}</p><p>${tr('Tamamlanan sprintin kapsamını değiştirmek veya yeniden test yapmak için sprinti Aktif olarak yeniden açabilirsin. Silme yerine arşivleme kullanılır.')}</p></div></section><section class="panel"><h2>${tr('Teknik durum ve isteğe bağlı özellikler')}</h2><div class="coverage-row"><strong>${tr('Uygulamada hazır')}</strong><div>${tr('PostgreSQL kalıcılığı; sunucuda durum hesabı; birim testleri; sağlık adresleri; güvenlik kontrolü; CI iş akışı; Dockerfile; README ve AI kullanım günlüğü.')}</div></div><div class="coverage-row"><strong>${tr('VibeHub yayını')}</strong><div>${tr('Web servisi PostgreSQL’e ortam değişkenleriyle bağlanır. Kaynak sınırları ve sağlık kontrolleri VibeHub’da yönetilir.')}</div></div><div class="coverage-row"><strong>${tr('İsteğe bağlılar')}</strong><div>${tr('Kullanıcı girişi, proje bazında PM / iş analisti / QA yetkileri ve kullanıcı yönetimi hazırdır. Açık test adımlarına kanıt ekleyebilirsin.')}</div></div></section>`
  );
}
const field = (label, name, value = '', type = 'text', max = 160) =>
  `<label>${label}<input name="${name}" value="${esc(value)}" type="${type}" maxlength="${max}" required></label>`;
const area = (label, name, value = '', required = false) =>
  `<label>${label}<textarea name="${name}" maxlength="${name === 'criteria' ? 2000 : 1000}" ${required ? 'required' : ''}>${esc(value)}</textarea></label>`;
const select = (label, name, items, value) =>
  `<label>${label}<select name="${name}" required>${items.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const priority = (value) =>
  select(
    tr('Öncelik'),
    'priority',
    [
      ['high', tr('Yüksek')],
      ['medium', tr('Orta')],
      ['low', tr('Düşük')],
    ],
    value || 'medium',
  );
function stepEditor(step = {}, i = 0) {
  return `<div class="editor-step"><header><span>${tr('Adım')} <b class="step-order">${i + 1}</b></span><div class="actions">${btn(tr('Yukarı'), 'step-up', '', 'small')}${btn(tr('Aşağı'), 'step-down', '', 'small')}${btn(tr('Kaldır'), 'step-remove', '', 'small')}</div></header><div class="form-two"><label>${tr('Yapılacak işlem')}<textarea class="action-input" maxlength="500" required>${esc(step.action || '')}</textarea></label><label>${tr('Beklenen sonuç')}<textarea class="expected-input" maxlength="500" required>${esc(step.expected || '')}</textarea></label></div></div>`;
}
function openEditor(kind, key = null, extra = {}) {
  if (kind !== 'project' && !project()) return notify(tr('Önce bir proje oluştur.'), true);
  if (kind === 'requirement' && !owned('epics').some((e) => !e.archived))
    return notify(tr('Önce Proje ve epicler bölümünden bir epic ekle.'), true);
  if (kind === 'test' && !owned('requirements').length)
    return notify(tr('Önce bir gereksinim ekle.'), true);
  if (kind === 'run' && !owned('sprints').some((s) => s.state === 'active'))
    return notify(tr('Önce gereksinimleri içeren aktif bir sprint oluştur.'), true);
  if (!buttonAllowed(key ? 'edit-' + kind : 'new-' + kind))
    return notify(tr('Bu işlem için yetkin yok.'), true);
  editorKind = kind;
  editorId = key;
  const names = {
    project: tr('Proje'),
    epic: 'Epic',
    requirement: tr('Gereksinim'),
    test: tr('Test senaryosu'),
    sprint: 'Sprint',
    run: tr('Test çalıştırması'),
  };
  const plurals = {
    project: 'projects',
    epic: 'epics',
    requirement: 'requirements',
    test: 'tests',
    sprint: 'sprints',
  };
  const x = key ? find(plurals[kind], key) : {};
  let body = '';
  $('dialog-title').textContent =
    language === 'en'
      ? (key ? 'Edit ' : 'Create ') + names[kind].toLowerCase()
      : `${names[kind]} ${key ? 'düzenle' : 'oluştur'}`;
  $('form-error').textContent = '';
  $('dialog-submit').textContent = kind === 'run' ? tr('Çalıştırmayı başlat') : tr('Kaydet');
  if (kind === 'project')
    body =
      field(tr('Proje adı'), 'name', x.name, 'text', 100) +
      area(tr('Açıklama'), 'description', x.description);
  if (kind === 'epic')
    body =
      field(tr('Epic başlığı'), 'title', x.title, 'text', 120) +
      priority(x.priority) +
      area(tr('Açıklama'), 'description', x.description);
  if (kind === 'requirement')
    body =
      field(tr('Gereksinim başlığı'), 'title', x.title) +
      `<div class="form-two">${select(
        tr('Bağlı epic'),
        'epicId',
        owned('epics')
          .filter((e) => !e.archived)
          .map((e) => [e.id, `${e.code} · ${e.title}`]),
        x.epicId || extra.epicId,
      )}${priority(x.priority)}</div>` +
      area(tr('Açıklama'), 'description', x.description) +
      area(tr('Kabul kriterleri'), 'criteria', x.criteria, true) +
      (key
        ? `<p class="help">${tr('Tanım veya kabul kriteri değişirse yeni sürüm oluşur; eski test sonuçları geçmişte korunur.')}</p>`
        : '');
  if (kind === 'test')
    body =
      field(tr('Test başlığı'), 'title', x.title) +
      select(
        tr('Bağlı gereksinim'),
        'requirementId',
        owned('requirements').map((r) => [r.id, `${r.code} · ${r.title}`]),
        x.requirementId || extra.requirementId,
      ) +
      area(tr('Ön koşul'), 'precondition', x.precondition) +
      `<div><h3>${tr('Sıralı adımlar')}</h3><p class="help">${tr('Her adımın yapılacak işlemini ve beklenen sonucunu belirt.')}</p></div><div id="step-editors">${(x.steps || [{}]).map(stepEditor).join('')}</div>${btn(tr('+ Adım ekle'), 'step-add')}`;
  if (kind === 'sprint')
    body =
      field(tr('Sprint adı'), 'name', x.name, 'text', 100) +
      area(tr('Sprint hedefi'), 'goal', x.goal) +
      `<div class="form-two">${field(tr('Başlangıç tarihi'), 'start', x.start || new Date().toISOString().slice(0, 10), 'date')}${field(tr('Bitiş'), 'end', x.end || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10), 'date')}</div>` +
      select(
        tr('Durum'),
        'state',
        [
          ['planned', tr('Planlandı')],
          ['active', tr('Aktif')],
          ['completed', tr('Tamamlandı')],
        ],
        x.state || 'planned',
      ) +
      `<label>${tr('Sprint kapsamı')}</label><div class="check-list">${
        owned('requirements')
          .map(
            (r) =>
              `<label class="check-item"><input type="checkbox" name="requirementIds" value="${r.id}" ${x.requirementIds?.includes(r.id) ? 'checked' : ''}><span>${r.code} · ${esc(r.title)}</span></label>`,
          )
          .join('') || `<p>${tr('Önce bir gereksinim oluştur.')}</p>`
      }</div>`;
  if (kind === 'run') {
    const ts = owned('tests').filter((t) => !t.archived);
    if (!ts.length) {
      notify(tr('Önce test senaryosu oluştur.'), true);
      return;
    }
    body =
      `<div class="notice">${tr('Bir test yürütme kaydı açılacak. Adımları QA uygular ve sonuçlarını tek tek kaydeder.')}</div>` +
      select(
        tr('Test senaryosu'),
        'testId',
        ts.map((t) => [t.id, `${t.code} · ${t.title}`]),
        extra.testId,
      ) +
      select(
        tr('Aktif sprint'),
        'sprintId',
        owned('sprints')
          .filter((s) => s.state === 'active')
          .map((s) => [s.id, s.name]),
        extra.sprintId ||
          owned('sprints').find(
            (s) =>
              s.state === 'active' &&
              s.requirementIds.includes(ts.find((t) => t.id === extra.testId)?.requirementId),
          )?.id ||
          sprintId,
      ) +
      `<p class="help">${tr('Sonuçlar')} ${esc(state.user.name)}${language === 'en' ? '.' : ' adına kaydedilecek.'}</p>` +
      `<p class="help">${tr('Testin bağlı olduğu gereksinim seçilen sprintin kapsamında olmalı.')}</p>`;
  }
  $('dialog-body').innerHTML = body;
  $('dialog').showModal();
}
$('editor').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(e.target),
    input = Object.fromEntries(data);
  if (editorKind === 'user' || editorKind === 'member') {
    $('dialog-submit').disabled = true;
    try {
      await api(editorKind === 'user' ? '/api/users' : '/api/members', {
        method: 'POST',
        body: JSON.stringify({ ...input, projectId }),
      });
      $('dialog').close();
      await refresh(false);
      await loadTeam();
      page = 'team';
      render();
      notify(
        editorKind === 'user'
          ? tr('Kullanıcı oluşturuldu. Şimdi projeye rol atayabilirsin.')
          : tr('Üyelik güncellendi.'),
      );
    } catch (error) {
      $('form-error').textContent = error.message;
    } finally {
      $('dialog-submit').disabled = false;
    }
    return;
  }
  if (editorId) input.id = editorId;
  input.projectId = projectId;
  if (editorKind === 'test')
    input.steps = [...document.querySelectorAll('.editor-step')].map((el) => ({
      action: el.querySelector('.action-input').value,
      expected: el.querySelector('.expected-input').value,
    }));
  if (editorKind === 'sprint') input.requirementIds = data.getAll('requirementIds');
  $('dialog-submit').disabled = true;
  try {
    const out = await act(editorKind === 'run' ? 'run.start' : editorKind + '.save', input);
    $('dialog').close();
    if (editorKind === 'run') {
      selectedRun = out.entityId;
      page = 'run';
    }
    if (page === 'tree' && ['requirement', 'test'].includes(editorKind)) {
      const req = find('requirements', editorKind === 'test' ? input.requirementId : out.entityId);
      const open = treeViews.get(treeKey());
      const groups = owned('sprints')
        .filter((s) => s.requirementIds.includes(req.id))
        .map((s) => s.id);
      if (!groups.length) groups.push('backlog');
      for (const id of treeMode === 'sprint' ? groups : ['']) {
        if (id) open?.add(id);
        const prefix = id ? id + '/' : '';
        open?.add(prefix + req.epicId);
        if (editorKind === 'test') open?.add(prefix + req.id);
      }
    }
    if (editorKind === 'project') {
      projectId = out.entityId;
      if (!editorId) {
        if (location.search) window.history.replaceState(null, '', '/');
        sprintId = null;
        reqFilter = { search: '', epic: '', status: '' };
      }
      page = 'tree';
    }
    if (editorKind === 'sprint') {
      sprintId = out.entityId;
      page = 'sprints';
    }
    render();
  } catch (err) {
    $('form-error').textContent = err.message;
  } finally {
    $('dialog-submit').disabled = false;
  }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.closest('#map-detail')) $('map-detail').close();
    if (b.dataset.page) {
      if (b.dataset.page === 'requirements') reqFilter = { search: '', epic: '', status: '' };
      page = b.dataset.page;
      if (page === 'team') await loadTeam();
      render();
      return;
    }
    const a = b.dataset.action,
      k = b.dataset.id;
    if (a === 'map-wide') {
      mapWide = !mapWide;
      b.closest('.project-tree').classList.toggle('map-wide', mapWide);
      b.setAttribute('aria-pressed', String(mapWide));
      b.textContent = mapWide ? tr('↙ Küçült') : tr('⛶ Tam ekran');
      return;
    }
    if (a === 'tree-mode') {
      treeMode = k;
      render();
      return;
    }
    if (a === 'map-close') return;
    if (a === 'map-req' || a === 'map-test' || a === 'map-epic') {
      const scopeId = b.closest('.map-card').dataset.scope;
      if (find('sprints', scopeId)) sprintId = scopeId;
      return mapDetail(a, k, scopeId);
    }
    if (a === 'map-toggle' || a === 'tree-expand' || a === 'tree-collapse') {
      const single = a === 'map-toggle';
      const controls = single
        ? [b.closest('.map-card').querySelector('.map-toggle')]
        : document.querySelectorAll('.map-toggle');
      const area = $('map-area');
      const before = b.getBoundingClientRect().top;
      for (const control of controls) {
        const list = control.closest('li').querySelector('ul');
        const show = single ? list.hidden : a === 'tree-expand';
        list.hidden = !show;
        control.setAttribute('aria-expanded', String(show));
        control.textContent = show ? '−' : '+';
        treeViews.get(treeKey())[show ? 'add' : 'delete'](control.dataset.id);
      }
      if (single) {
        area.scrollTop += b.getBoundingClientRect().top - before;
        const next = b.closest('li').querySelector('ul');
        if (!next.hidden)
          next.querySelector('.map-card').scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else if (area) area.scrollTo(0, 0);
      return;
    }
    if (['map-in', 'map-out', 'map-fit'].includes(a)) {
      const area = $('map-area'),
        canvas = $('map-canvas');
      if (!canvas) return;
      const level = Number(canvas.style.zoom || 1);
      const next =
        a === 'map-fit'
          ? Math.min(
              1,
              area.clientWidth / canvas.offsetWidth,
              area.clientHeight / canvas.offsetHeight,
            )
          : level + (a === 'map-in' ? 0.1 : -0.1);
      canvas.style.zoom = Math.min(
        1.6,
        Math.max(a === 'map-fit' ? 0.01 : 0.1, Math.floor(next * 100 + 0.00001) / 100),
      ).toFixed(2);
      if (a === 'map-fit') {
        // Font and border rounding can change node sizes after zoom.
        for (let i = 0; i < 3; i++) {
          const ratio = Math.min(
            area.clientHeight / area.scrollHeight,
            area.clientWidth / area.scrollWidth,
          );
          if (ratio >= 1) break;
          canvas.style.zoom = Math.max(
            0.01,
            Math.floor(Number(canvas.style.zoom) * ratio * 100) / 100,
          );
        }
      }
      $('map-level').textContent = Math.round(Number(canvas.style.zoom) * 100) + '%';
      return;
    }
    if (a === 'goto-projects' || a === 'goto-requirements') {
      page = a.slice(5);
      render();
      return;
    }
    if (a === 'new-user' || a === 'new-member') {
      openTeamEditor(a === 'new-user' ? 'user' : 'member');
      return;
    }
    if (a === 'user-status') {
      await api('/api/users/status', {
        method: 'POST',
        body: JSON.stringify({ id: k, active: b.dataset.active === 'true' }),
      });
      await refresh(false);
      await loadTeam();
      render();
      return;
    }

    if (
      a?.startsWith('new-') &&
      ['project', 'epic', 'requirement', 'test', 'sprint', 'run'].includes(a.slice(4))
    )
      return openEditor(a.slice(4));
    if (a?.startsWith('edit-')) return openEditor(a.slice(5), k);
    if (a === 'new-requirement-for') return openEditor('requirement', null, { epicId: k });
    if (a === 'epic-requirements') {
      reqFilter = { search: '', epic: k, status: '' };
      page = 'requirements';
      render();
      return;
    }
    if (a === 'new-test-for') return openEditor('test', null, { requirementId: k });
    if (a === 'start-test')
      return openEditor('run', null, {
        testId: k,
        sprintId: b.closest('#map-detail')?.dataset.scope,
      });
    if (a === 'open-req') {
      selectedReq = k;
      page = 'requirement';
      render();
    }
    if (a === 'open-run') {
      selectedRun = k;
      page = 'run';
      render();
    }
    if (a === 'open-sprint') {
      sprintId = k;
      page = 'dashboard';
      render();
    }
    if (a === 'page-runs') {
      page = 'runs';
      render();
    }
    if (a === 'coverage') {
      page = 'coverage';
      render();
    }
    if (a === 'archive-project' || a === 'archive-epic' || a === 'archive-test') {
      const kind = a.slice(8);
      await act(kind + '.archive', { id: k });
      render();
    }
    if (a === 'copy-test') {
      await act('test.copy', { id: k });
      render();
    }
    if (a === 'filter-req') {
      readRequirementFilters();
      render();
    }
    if (a === 'save-step') {
      b.disabled = true;
      await act('run.step', {
        id: selectedRun,
        index: Number(k),
        result: $('result-' + k).value,
        actual: $('actual-' + k).value,
      });
      render();
    }
    if (a === 'finish-run') {
      b.disabled = true;
      await act('run.finish', { id: k, note: $('finish-note').value });
      render();
    }
    if (a === 'compare-test') {
      compareTest = k;
      page = 'compare';
      render();
    }
    if (a === 'refresh-compare')
      $('comparison-results').innerHTML =
        compareCard(find('runs', $('compare-left').value)) +
        compareCard(find('runs', $('compare-right').value));
    if (a === 'step-add') {
      if (document.querySelectorAll('.editor-step').length >= 30)
        return notify(tr('En fazla 30 adım eklenebilir.'), true);
      $('step-editors').insertAdjacentHTML(
        'beforeend',
        stepEditor({}, document.querySelectorAll('.editor-step').length),
      );
    }
    if (['step-up', 'step-down', 'step-remove'].includes(a)) {
      const row = b.closest('.editor-step');
      if (a === 'step-remove') {
        if (document.querySelectorAll('.editor-step').length === 1)
          return notify(tr('En az bir adım gerekli.'), true);
        row.remove();
      }
      if (a === 'step-up' && row.previousElementSibling)
        row.parentElement.insertBefore(row, row.previousElementSibling);
      if (a === 'step-down' && row.nextElementSibling)
        row.parentElement.insertBefore(row.nextElementSibling, row);
      document.querySelectorAll('.step-order').forEach((n, i) => (n.textContent = i + 1));
    }
  } catch (err) {
    notify(err.message, true);
    b.disabled = false;
  }
});
$('dialog-close').onclick = $('dialog-cancel').onclick = () => $('dialog').close();
document.querySelector('.brand').addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  page = 'tree';
  render();
});
$('project').addEventListener('change', (e) => {
  if (location.search) window.history.replaceState(null, '', '/');
  projectId = e.target.value;
  sprintId = owned('sprints').find((x) => x.state === 'active')?.id || owned('sprints')[0]?.id;
  page = 'tree';
  teamData = null;
  reqFilter = { search: '', epic: '', status: '' };
  render();
});
document.addEventListener('change', (e) => {
  if (e.target.matches('.proof input[type=file]')) return uploadProof(e.target);
  if (e.target.id === 'req-epic') {
    readRequirementFilters();
    render();
    $('req-epic').focus();
  } else if (e.target.id === 'sprint-select') {
    if (page === 'requirements') readRequirementFilters();
    sprintId = e.target.value;
    render();
  }
});
let polling = false;
async function pollChanges() {
  if (polling || mutating || !state || document.hidden) return;
  polling = true;
  try {
    const response = await fetch('/api/revision');
    if (!response.ok) return;
    const remote = await response.json();
    if (remote.revision > state.revision) {
      if (
        $('dialog').open ||
        $('map-detail')?.open ||
        uploading ||
        page === 'run' ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      )
        return;
      await refresh();
    }
  } catch {
    /* Retry on the next interval after a temporary connection loss. */
  } finally {
    polling = false;
  }
}
initLanguage(() => {
  if (!state) return;
  // Keep unsaved observations, filters and comparison selections on language change.
  const fields = [
    ...$('content').querySelectorAll('input[id]:not([type=file]),textarea[id],select[id]'),
  ].map((el) => [el.id, el.value]);
  $('toast').hidden = true;
  render();
  for (const [id, value] of fields) if ($(id)) $(id).value = value;
  if (page === 'compare' && $('comparison-results')) {
    $('comparison-results').innerHTML = ['compare-left', 'compare-right']
      .map((id) => compareCard(find('runs', $(id).value)))
      .join('');
  }
});
try {
  session = await api('/api/auth/me');
  const target = new URLSearchParams(location.search).get('tree');
  if (target) {
    projectId = target;
    page = 'tree';
  }
  await refresh();
  setInterval(pollChanges, 2000);
} catch (err) {
  $('content').innerHTML = empty(tr('Sunucuya bağlanılamadı'), err.message);
}

$('logout').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST', body: '{}' });
    location.replace('/login');
  } catch (error) {
    notify(error.message, true);
  }
});
async function loadTeam() {
  teamData = await api('/api/team?projectId=' + encodeURIComponent(projectId || ''));
}
function teamView() {
  if (!teamData)
    return heading(tr('Ekip'), tr('Birlikte daha iyi'), tr('Kullanıcılar yükleniyor…'));
  const roleCards = `<div class="team-intro"><article><strong>${tr('Proje yöneticisi')}</strong><p>${tr('Proje, epic, sprint ve ekip üyeliklerini yönetir.')}</p></article><article><strong>${tr('İş analisti')}</strong><p>${tr('Gereksinimleri ve kabul kriterlerini düzenler.')}</p></article><article><strong>${tr('QA analisti')}</strong><p>${tr('Testleri tasarlar, çalıştırır ve sonuçları kaydeder.')}</p></article></div>`;
  const rows = teamData.members
    .map(
      (u) =>
        `<tr><td><strong>${esc(u.name)}</strong><small>${esc(u.email)}</small></td><td><span class="role-pill">${esc(roleNames()[u.is_admin ? 'admin' : u.role])}</span></td><td>${u.active ? tr('Etkin') : tr('Devre dışı')}</td></tr>`,
    )
    .join('');
  const users = teamData.isAdmin
    ? `<section class="panel"><div class="panel-heading"><h2>${tr('Çalışma alanı kullanıcıları')}</h2>${btn(tr('Kullanıcı oluştur'), 'new-user', '', 'primary')}</div><div class="table-wrap"><table><thead><tr><th>${tr('Kullanıcı')}</th><th>${tr('Hesap')}</th><th></th></tr></thead><tbody>${teamData.users.map((u) => `<tr><td><strong>${esc(u.name)}</strong><small>${esc(u.email)}</small></td><td>${u.active ? tr('Etkin') : tr('Devre dışı')}</td><td>${u.id === state.user.id ? `<span class="help">${tr('Sen')}</span>` : `<button data-action="user-status" data-id="${u.id}" data-active="${!u.active}" class="small">${u.active ? tr('Devre dışı bırak') : tr('Etkinleştir')}</button>`}</td></tr>`).join('')}</tbody></table></div></section>`
    : '';
  return (
    heading(
      tr('İnsanlar ve roller'),
      tr('Ekip'),
      tr('Herkes ne yapacağını bilir. Her projenin kendi ekibi ve rolleri vardır.'),
    ) +
    roleCards +
    `<section class="panel"><div class="panel-heading"><h2>${esc(project()?.name || tr('Proje seçilmedi'))}</h2>${project() && teamData.canManage ? btn(tr('Üye / rol düzenle'), 'new-member', '', 'primary') : ''}</div>${rows ? `<div class="table-wrap"><table><thead><tr><th>${tr('Ekip üyesi')}</th><th>${tr('Proje rolü')}</th><th>${tr('Hesap')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty(tr('Henüz üye yok'), tr('Bir kullanıcıyı e-posta adresiyle projeye ekle.'))}</section>` +
    users
  );
}
function openTeamEditor(kind) {
  editorKind = kind;
  editorId = null;
  $('form-error').textContent = '';
  $('dialog-submit').textContent = tr('Kaydet');
  $('dialog-title').textContent = kind === 'user' ? tr('Yeni kullanıcı') : tr('Proje üyeliği');
  $('dialog-body').innerHTML =
    kind === 'user'
      ? field(tr('Ad soyad'), 'name', '', 'text', 100) +
        field(tr('E-posta'), 'email', '', 'email', 254) +
        `<label>${tr('İlk şifre')}<input name="password" type="password" autocomplete="new-password" required minlength="12" maxlength="128"></label><p class="help">${tr('En az 12 karakter. Kullanıcı oluşturulduktan sonra bu projeye rol atayabilirsin.')}</p>`
      : field(tr('Kullanıcının e-postası'), 'email', '', 'email', 254) +
        select(
          tr('Proje rolü'),
          'role',
          [
            ['pm', tr('Proje yöneticisi')],
            ['ba', tr('İş analisti')],
            ['qa', tr('QA analisti')],
            ['remove', tr('Projeden çıkar')],
          ],
          'qa',
        ) +
        `<p class="help">${tr('Mevcut kullanıcıyı ekleyebilir, rolünü değiştirebilir veya projeden çıkarabilirsin.')}</p>`;
  $('dialog').showModal();
}
