function validateClient(data) {
  const errors = {};
  if (!data.problem) errors.problem = 'Опишите задачу.';
  else if ([...data.problem].length > 2500) errors.problem = 'Сократите описание до 2500 символов.';
  const email = /^[\w!#$%&'*+\/=?^{}|~-]+(?:\.[\w!#$%&'*+\/=?^{}|~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  const telegram = /^(?:@[a-z0-9_]{5,32}|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/[a-z0-9_]{5,32}\/?)$/i;
  if (!data.contact) errors.contact = 'Укажите, куда вам ответить.';
  else if (data.contact.length > 254 || !(email.test(data.contact) || telegram.test(data.contact))) errors.contact = 'Укажите корректный email, @username или ссылку t.me.';
  if (!data.phone || data.phone === '+7') errors.phone = 'Укажите номер для связи.';
  else if (!/^\+7[0-9 ().-]{10,30}$/.test(data.phone) || !/^7\d{10}$/.test(data.phone.replace(/\D/g, ''))) errors.phone = 'Введите 10 цифр после +7.';
  if (data.consent !== true) errors.consent = 'Подтвердите согласие на обработку персональных данных.';
  for (const key of ['problem', 'contact', 'phone']) {
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(data[key])) errors[key] = 'Удалите недопустимые символы.';
  }
  return errors;
}
export function mountContactForm(formEl, { callbackContext = null, preview = false, onSubmit, onSuccess, onReset } = {}) {
  if (!formEl) return;
  const callback = Boolean(callbackContext);
  const fields = callback ? ['name', 'phone', 'consent'] : ['problem', 'contact', 'phone', 'consent'];
  const actionLabel = callback ? 'Заказать звонок' : 'Обсудить задачу';
  const problem = formEl.elements.problem;
  if (problem) formEl.addEventListener('pointerdown', event => {
    if (event.target === problem || event.target.closest('input, button, a, label')) return;
    const rect = problem.getBoundingClientRect();
    if (event.clientX >= rect.left - 6 && event.clientX <= rect.right + 6 && event.clientY >= rect.top - 6 && event.clientY <= rect.bottom + 6) {
      event.preventDefault();
      problem.focus();
    }
  });
  const trap = document.createElement('input');
  trap.name = 'website'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.className = 'sr-only'; trap.setAttribute('aria-hidden', 'true'); formEl.append(trap);
  const button = formEl.querySelector('button[type="submit"]');
  button.disabled = false;
  const buttonLabel = button.querySelector('.form-submit-label');
  const status = formEl.querySelector('.form-status');
  const phone = formEl.elements.phone;
  const placeCaretAfterPrefix = () => {
    if (!phone.value) phone.value = '+7';
    if (phone.value === '+7') phone.setSelectionRange(2, 2);
  };
  phone.addEventListener('focus', placeCaretAfterPrefix);
  phone.addEventListener('click', placeCaretAfterPrefix);
  phone.addEventListener('input', () => {
    const digits = phone.value.replace(/\D/g, '');
    const hasPrefix = phone.value.startsWith('+7') || (/^[78]/.test(digits) && digits.length === 11);
    const number = (hasPrefix ? digits.slice(1) : digits).slice(0, 10);
    let value = '+7';
    if (number) value += ' (' + number.slice(0, 3);
    if (number.length > 3) value += ') ' + number.slice(3, 6);
    if (number.length > 6) value += '-' + number.slice(6, 8);
    if (number.length > 8) value += '-' + number.slice(8);
    phone.value = value;
  });

  function showErrors(errors) {
    let firstInvalid;
    for (const key of fields) {
      const message = errors[key] || '';
      const field = formEl.elements[key];
      formEl.querySelector('#' + field.id + '-error').textContent = message;
      field.setAttribute('aria-invalid', String(Boolean(message)));
      if (message && !firstInvalid) firstInvalid = field;
    }
    firstInvalid?.focus();
    return Boolean(firstInvalid);
  }

  formEl.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    onSubmit?.();
    const data = callback ? {
      type: 'callback',
      ...callbackContext,
      name: formEl.elements.name.value.trim(),
      phone: formEl.elements.phone.value.trim(),
      consent: formEl.elements.consent.checked,
      website: trap.value
    } : {
      problem: formEl.elements.problem.value.trim(),
      contact: formEl.elements.contact.value.trim(),
      phone: formEl.elements.phone.value.trim(),
      consent: formEl.elements.consent.checked,
      website: trap.value
    };
    status.textContent = '';
    status.className = 'form-status';
    if (location.hostname === 'damvi.ru' && location.protocol !== 'https:') {
      status.classList.add('is-error');
      status.textContent = 'Для безопасной отправки заявки откройте https://damvi.ru. Защищённое соединение должно быть доступно.';
      return;
    }
    const errors = callback ? validateClient({ ...data, problem: 'Звонок', contact: 'office@damvi.ru' }) : validateClient(data);
    if (callback && ([...data.name].length > 15 || !/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(data.name))) errors.name = 'Укажите имя (до 15 символов).';
    if (showErrors(errors)) return;
    if (preview) {
      status.classList.add('is-error');
      status.textContent = 'Это тестовая версия сайта. Отправка формы будет доступна на основном сайте. Напишите на office@damvi.ru.';
      return;
    }
    button.disabled = true;
    buttonLabel.textContent = 'Отправляем…';
    const fallback = 'Не удалось отправить заявку. Попробуйте ещё раз или напишите на office@damvi.ru.';
    try {
      const response = await fetch('/api/contact.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        if (!showErrors(result?.errors || {})) {
          status.classList.add('is-error');
          status.textContent = result?.errors?.problem || result?.message || fallback;
        }
        return;
      }
      onSuccess?.();
      formEl.style.minHeight = formEl.offsetHeight + 'px';
      formEl.classList.add('is-sent');
      formEl.innerHTML = `<div class="form-confirmation" tabindex="-1">
        <svg class="form-confirmation-check" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M15 33l11 11 23-25" pathLength="1" />
        </svg>
        <p><strong>${callback ? 'Звонок заказан' : 'Заявка отправлена'}</strong></p>
        <p>${callback ? 'Позвоним на указанный номер.' : 'Напишем вам по указанному контакту.'}</p>
      </div>`;
      formEl.querySelector('.form-confirmation').focus({ preventScroll: true });
      if (!callback) window.setTimeout(() => {
        if (!formEl.isConnected) return;
        const restoreFocus = formEl.contains(document.activeElement);
        onReset?.(formEl);
        if (restoreFocus) document.querySelector('#problem')?.focus({ preventScroll: true });
      }, 5000);
    } catch {
      status.classList.add('is-error');
      status.textContent = fallback;
    } finally {
      button.disabled = false;
      buttonLabel.textContent = actionLabel;
    }
  });
}
// One modal and one transport, shared by the homepage, blog, and service pages.
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const publicPath = /^(?:\/|\/(?:projects|privacy|consent|legal|analytics-consent)|\/(?:services|goals)\/[a-z0-9-]+|\/blog\/(?:[a-z0-9-]+\/|page\/[0-9]+\/)?)$/;
let callbackOptions;
let activeCallback;
function closeCallback() { activeCallback?.close(); }

function openCallback(trigger) {
  if (activeCallback?.open) return;
  const kind = trigger.dataset.requestCallback;
  const path = location.pathname;
  const source = ['footer', 'article'].includes(kind) ? kind : 'service';
  const page = path.length <= 160 && publicPath.test(path) ? path : '';
  if (source === 'service' && !slugPattern.test(kind)) return;
  if (source === 'article' && !/^\/blog\/[a-z0-9-]+\/$/.test(page)) return;
  const callbackContext = { source, page, ...(source === 'service' ? { service: kind } : {}) };

  const dialog = document.createElement('dialog');
  dialog.className = 'callback-dialog';
  dialog.setAttribute('aria-labelledby', 'callback-title');
  dialog.innerHTML = `<div class="callback-inner">
    <button class="callback-close" type="button" aria-label="Закрыть окно">×</button>
    <p class="section-label">Связаться с damvi</p><h2 id="callback-title">Заказать звонок</h2>
    <p class="callback-note">Оставьте имя и номер. Мы перезвоним, чтобы обсудить вашу задачу.</p>
    <form class="contact-form callback-form" novalidate>
      <div class="form-field"><label for="callback-name">Имя</label><input id="callback-name" name="name" autocomplete="given-name" maxlength="15" aria-describedby="callback-name-error" required autofocus><p id="callback-name-error" class="field-error" aria-live="polite"></p></div>
      <div class="form-field"><label for="callback-phone">Номер телефона</label><input id="callback-phone" name="phone" type="tel" autocomplete="tel" value="+7" aria-describedby="callback-phone-error" required><p id="callback-phone-error" class="field-error" aria-live="polite"></p></div>
      <div class="form-consent"><label class="consent-checkbox" for="callback-consent"><input id="callback-consent" name="consent" type="checkbox" aria-describedby="callback-consent-error" required><span>Я согласен на <a href="/consent" data-static-page target="_blank" rel="noopener">обработку персональных данных</a></span></label><p class="field-error" id="callback-consent-error" aria-live="polite"></p></div>
      <button class="button button-red button-shine" type="submit" disabled><span class="form-submit-label">Заказать звонок</span></button>
      <p class="form-status" role="status"></p>
    </form></div>`;
  dialog.querySelector('a').href = callbackOptions.consentHref;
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
  mountContactForm(dialog.querySelector('form'), { ...callbackOptions, callbackContext });
  dialog.showModal();
  if (callbackOptions.onShine) callbackOptions.onShine();
  else dialog.querySelector('button[type=submit]').classList.add('is-shine-visible');
}
export function configureCallback(options = {}) {
  if (callbackOptions) return;
  callbackOptions = { consentHref: '/consent', ...options };
  document.addEventListener('click', event => {
    const trigger = event.target.closest('button[data-request-callback]');
    if (trigger) openCallback(trigger);
  });
  window.addEventListener('popstate', closeCallback);

}
