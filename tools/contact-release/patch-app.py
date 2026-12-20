"""One-time shared migration for canonical and already-versioned app modules."""
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b,1)
edit("contacts: { email: '', telegram:", "contacts: { email: 'office@damvi.ru', telegram:")
start=s.index('  const contacts = ['); end=s.index('\n  return',start)
s=s[:start]+'''  const contacts = [
    `<button type="button" class="footer-callback" data-request-callback="footer" aria-haspopup="dialog">Заказать звонок</button>`,
    `<a href="${escape(config.contacts.telegram.url)}" target="_blank" rel="noreferrer">Telegram</a>`,
    `<a href="mailto:${escape(config.contacts.email)}">${escape(config.contacts.email)}</a>`
  ].join('');'''+s[end:]
edit('<a class="button button-red button-shine" href="/#contact-form">Связаться</a>', '<button type="button" class="button button-red button-shine" data-request-callback="${escape(service.slug)}" aria-haspopup="dialog">Заказать звонок</button>')
edit("${innerHeader('Наши работы', '', '/#works', 'direction-title')}", "${innerHeader('Наши работы', 'ПОРТФОЛИО DAMVI', '/#works', 'direction-title')}")
p1=s.index('<section class="projects-page">'); p2=s.index('<div class="projects-grid">',p1)
s=s[:p1]+'''<section class="projects-page"><div class="section-heading projects-heading"><h2>НАШИ РАБОТЫ</h2><p>Сайты и цифровые продукты, которые уже работают для бизнеса.</p></div>'''+s[p2:]
edit("function setupForm() {\n  const formEl = document.querySelector('#contact-form');\n  if (!formEl) return;", '''function setupForm(formEl = document.querySelector('#contact-form'), callbackService = '') {
  if (!formEl) return;
  const callback = Boolean(callbackService);
  const fields = callback ? ['name', 'phone', 'consent'] : ['problem', 'contact', 'phone', 'consent'];
  const actionLabel = callback ? 'Заказать звонок' : 'Обсудить задачу';''')
edit("  formEl.addEventListener('pointerdown'", "  if (problem) formEl.addEventListener('pointerdown'")
edit("const status = formEl.querySelector('#form-status');","const status = formEl.querySelector('.form-status');")
edit("    for (const key of ['problem', 'contact', 'phone', 'consent']) {","    for (const key of fields) {")
edit("      formEl.querySelector('#' + key + '-error').textContent = message;","      formEl.querySelector('#' + field.id + '-error').textContent = message;")
edit("    const data = {\n      problem:",'''    const data = callback ? {
      type: 'callback',
      service: callbackService,
      name: formEl.elements.name.value.trim(),
      phone: formEl.elements.phone.value.trim(),
      consent: formEl.elements.consent.checked,
      website: trap.value
    } : {
      problem:''')
edit("    if (showErrors(validateClient(data))) return;",'''    const errors = callback ? validateClient({ ...data, problem: 'Звонок', contact: 'office@damvi.ru' }) : validateClient(data);
    if (callback && ([...data.name].length > 15 || !/^[\\p{L}\\p{M}][\\p{L}\\p{M} .’'-]*$/u.test(data.name))) errors.name = 'Укажите имя (до 15 символов).';
    if (showErrors(errors)) return;''')
edit("    formEl.style.minHeight", "    formEl.style.minHeight") if False else None
edit("<p><strong>Заявка отправлена</strong></p>\n        <p>Напишем вам по указанному контакту.</p>","<p><strong>${callback ? 'Звонок заказан' : 'Заявка отправлена'}</strong></p>\n        <p>${callback ? 'Позвоним на указанный номер.' : 'Напишем вам по указанному контакту.'}</p>")
edit("      window.setTimeout(() => {\n        if (!formEl.isConnected)", "      if (!callback) window.setTimeout(() => {\n        if (!formEl.isConnected)")
edit("buttonLabel.textContent = 'Обсудить задачу';","buttonLabel.textContent = actionLabel;")
i=s.index('history.scrollRestoration')
s=s[:i]+'''// One native dialog, opened from any current service including SPA navigation.
let activeCallback;
function closeCallback() { activeCallback?.close(); }

function openCallback(trigger) {
  if (activeCallback?.open) return;
  const slug = trigger.dataset.requestCallback;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'callback-dialog';
  dialog.setAttribute('aria-labelledby', 'callback-title');
  dialog.innerHTML = withBasePath(`<div class="callback-inner">
    <button class="callback-close" type="button" aria-label="Закрыть окно">×</button>
    <p class="section-label">Связаться с damvi</p><h2 id="callback-title">Заказать звонок</h2>
    <p class="callback-note">Оставьте имя и номер. Мы перезвоним, чтобы обсудить вашу задачу.</p>
    <form class="contact-form callback-form" novalidate>
      <div class="form-field"><label for="callback-name">Имя</label><input id="callback-name" name="name" autocomplete="given-name" maxlength="15" aria-describedby="callback-name-error" required autofocus><p id="callback-name-error" class="field-error" aria-live="polite"></p></div>
      <div class="form-field"><label for="callback-phone">Номер телефона</label><input id="callback-phone" name="phone" type="tel" autocomplete="tel" value="+7" aria-describedby="callback-phone-error" required><p id="callback-phone-error" class="field-error" aria-live="polite"></p></div>
      <div class="form-consent"><label class="consent-checkbox" for="callback-consent"><input id="callback-consent" name="consent" type="checkbox" aria-describedby="callback-consent-error" required><span>Я согласен на <a href="/consent" data-static-page target="_blank" rel="noopener">обработку персональных данных</a></span></label><p class="field-error" id="callback-consent-error" aria-live="polite"></p></div>
      <button class="button button-red button-shine" type="submit" disabled><span class="form-submit-label">Заказать звонок</span></button>
      <p class="form-status" role="status"></p>
    </form></div>`);
  dialog.querySelector('.callback-close').addEventListener('click', closeCallback);
  let fromBackdrop = false;
  dialog.addEventListener('pointerdown', event => { fromBackdrop = event.target === dialog; });
  dialog.addEventListener('click', event => { if (fromBackdrop && event.target === dialog) closeCallback(); });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (activeCallback === dialog) activeCallback = undefined;
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  activeCallback = dialog;
  document.body.append(dialog);
  setupForm(dialog.querySelector('form'), slug);
  dialog.showModal();
  setupButtonShine();
}
document.addEventListener('click', event => {
  const trigger = event.target.closest('button[data-request-callback]');
  if (trigger) openCallback(trigger);
});
window.addEventListener('popstate', closeCallback);

'''+s[i:]
# The already deployed production app has the analytics hooks; preserve all of them.
if 'trackGoal(' in s:
 edit("trackGoal('lead_success', { placement: 'form' });","trackGoal('lead_success', { placement: 'form', leadType: callback ? 'callback' : 'main' });")
p.write_text(s)
