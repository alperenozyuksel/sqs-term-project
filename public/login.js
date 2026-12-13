const $ = (id) => document.getElementById(id);
const form = $('login-form');
let setup = false;
try {
  const response = await fetch('/api/auth/status');
  if (!response.ok) throw Error('Sunucuya ulaşılamadı. Sayfayı yenileyin.');
  const status = await response.json();
  setup = status.setupRequired;
  if (setup && !status.setupAllowed)
    throw Error('İlk hesap henüz oluşturulmadı. Kurulum için çalışma alanı yöneticine başvur.');
  if (setup && status.setupCodeRequired) {
    $('setup-code-field').hidden = false;
    form.elements.setupCode.disabled = false;
    form.elements.setupCode.required = true;
  }
  if (setup) {
    $('login-title').textContent = 'Yönetici hesabı oluştur';
    $('login-description').textContent = 'TestDesk çalışma alanını kur.';
    $('name-field').hidden = false;
    form.elements.name.required = true;
    form.elements.password.minLength = 12;
    form.elements.password.autocomplete = 'new-password';
    $('password-help').hidden = false;
    $('action').textContent = 'Hesabı oluştur';
    $('login-note').textContent = 'Mevcut projelerin bu hesaba bağlanacak. Kayıtların korunur.';
  }
  form.hidden = false;
} catch (error) {
  $('login-error').textContent = error.message;
  form.hidden = false;
  form.querySelectorAll('input,button').forEach((x) => (x.disabled = true));
} finally {
  $('login-loading').hidden = true;
}
$('toggle-password').addEventListener('click', () => {
  const show = form.elements.password.type === 'password';
  form.elements.password.type = show ? 'text' : 'password';
  $('toggle-password').setAttribute('aria-pressed', String(show));
  $('toggle-password').setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  $('login-error').textContent = '';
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
    $('login-error').textContent = error.message;
  } finally {
    $('login-submit').disabled = false;
  }
});
