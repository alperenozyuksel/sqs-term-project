import { initLanguage, tr, message } from './i18n.mjs';
const $ = (id) => document.getElementById(id);
const form = $('login-form');
let setup = false;
let errorText = '';
function showError(value) {
  errorText = value;
  $('login-error').textContent = message(value);
}
function labels() {
  if (setup) {
    $('login-title').textContent = tr('Yönetici hesabı oluştur');
    $('login-description').textContent = tr('TestDesk çalışma alanını kur.');
    $('action').textContent = tr('Hesabı oluştur');
    $('login-note').textContent = tr('Mevcut projelerin bu hesaba bağlanacak. Kayıtların korunur.');
  }
  $('toggle-password').setAttribute(
    'aria-label',
    tr(form.elements.password.type === 'text' ? 'Şifreyi gizle' : 'Şifreyi göster'),
  );
  showError(errorText);
}
initLanguage(labels);
try {
  const response = await fetch('/api/auth/status');
  if (!response.ok) throw Error('Sunucuya ulaşılamadı. Sayfayı yenileyin.');
  const status = await response.json();
  setup = status.setupRequired && status.setupAllowed;
  if (status.setupRequired && !status.setupAllowed)
    throw Error('İlk hesap henüz oluşturulmadı. Kurulum için çalışma alanı yöneticine başvur.');
  if (setup && status.setupCodeRequired) {
    $('setup-code-field').hidden = false;
    form.elements.setupCode.disabled = false;
    form.elements.setupCode.required = true;
  }
  if (setup) {
    labels();
    $('name-field').hidden = false;
    form.elements.name.required = true;
    form.elements.password.minLength = 12;
    form.elements.password.autocomplete = 'new-password';
    $('password-help').hidden = false;
  }
  form.hidden = false;
} catch (error) {
  showError(error.message);
  form.hidden = false;
  form.querySelectorAll('input,button').forEach((x) => (x.disabled = true));
} finally {
  $('login-loading').hidden = true;
}
$('toggle-password').addEventListener('click', () => {
  const show = form.elements.password.type === 'password';
  form.elements.password.type = show ? 'text' : 'password';
  $('toggle-password').setAttribute('aria-pressed', String(show));
  labels();
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showError('');
  $('login-submit').disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    const response = await fetch(setup ? '/api/auth/setup' : '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Giriş yapılamadı.');
    form.reset();
    location.replace('/');
  } catch (error) {
    showError(error.message);
  } finally {
    $('login-submit').disabled = false;
  }
});
