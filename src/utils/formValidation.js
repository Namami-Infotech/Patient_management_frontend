const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

/**
 * Validates an email input using a strict user@domain.tld check and syncs setCustomValidity.
 */
export function applyEmailValidity(inputEl, rawValue, required = true) {
  if (!inputEl?.setCustomValidity) return true;
  const trimmed = String(rawValue ?? inputEl.value ?? '').trim();
  if (!trimmed) {
    inputEl.setCustomValidity(required ? 'Email address is required.' : '');
    return !required;
  }
  const valid = STRICT_EMAIL_REGEX.test(trimmed);
  inputEl.setCustomValidity(valid ? '' : 'Please enter a valid email address (e.g. name@example.com).');
  return valid;
}

/**
 * Normalizes a phone string by keeping digits only.
 */
export function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

/**
 * Validates that a phone input contains exactly 10 digits
 * and syncs native ValidityState via setCustomValidity.
 */
export function applyPhoneValidity(inputEl, rawValue) {
  if (!inputEl?.setCustomValidity) return true;
  const trimmed = String(rawValue ?? inputEl.value ?? '').trim();
  if (!trimmed) {
    inputEl.setCustomValidity('');
    return false;
  }
  const normalized = normalizePhone(trimmed);
  const valid = /^\d{10}$/.test(normalized);
  inputEl.setCustomValidity(valid ? '' : 'Please enter a valid 10-digit phone number.');
  return valid;
}

/**
 * Attaches consistent ARIA validation sync and polite live-region error announcements
 * matching :user-invalid, plus fallback .user-invalid-fallback for older browsers.
 */
let liveAnnouncer = null;
let announceTimer = null;

function getAnnouncer() {
  if (typeof document === 'undefined') return null;
  if (!liveAnnouncer) {
    liveAnnouncer = document.createElement('div');
    liveAnnouncer.setAttribute('aria-live', 'polite');
    liveAnnouncer.className = 'visually-hidden';
    document.body.append(liveAnnouncer);
  }
  return liveAnnouncer;
}

export function syncFieldAria(el, announce = false) {
  if (!el || !el.matches?.('input, select, textarea')) return;
  const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports?.('selector(:user-invalid)');
  const invalid = supportsUserInvalid
    ? el.matches(':user-invalid')
    : el.classList.contains('user-invalid-fallback');

  const errorId = el.dataset?.error;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);

  if (invalid) {
    el.setAttribute('aria-invalid', 'true');
    if (errorId) ids.push(errorId);
    if (announce && errorId) {
      const errNode = document.getElementById(errorId);
      const announcer = getAnnouncer();
      if (errNode && announcer) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
        announceTimer = setTimeout(() => {
          announcer.textContent = errNode.textContent.trim();
        }, 450);
      }
    }
  } else {
    el.setAttribute('aria-invalid', 'false');
  }

  if (ids.length) {
    el.setAttribute('aria-describedby', ids.join(' '));
  } else {
    el.removeAttribute('aria-describedby');
  }
}

export function attachFormValidationHandlers(formEl) {
  if (!formEl) return () => {};

  const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports?.('selector(:user-invalid)');
  const dirtyMap = new WeakMap();

  formEl.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!el.hasAttribute('aria-invalid')) {
      el.setAttribute('aria-invalid', 'false');
    }
  });

  const onBlur = (e) => {
    const target = e.target;
    if (!target.matches?.('input, select, textarea')) return;
    if (!supportsUserInvalid) {
      const state = dirtyMap.get(target) || { interacted: false, blurred: false };
      state.blurred = true;
      dirtyMap.set(target, state);
      if (state.interacted) {
        target.classList.toggle('user-invalid-fallback', !target.validity.valid);
        target.classList.toggle('user-valid-fallback', target.validity.valid);
      }
    }
    syncFieldAria(target, true);
  };

  const onInput = (e) => {
    const target = e.target;
    if (!target.matches?.('input, select, textarea')) return;
    if (!supportsUserInvalid) {
      const state = dirtyMap.get(target) || { interacted: false, blurred: false };
      state.interacted = true;
      dirtyMap.set(target, state);
      if (state.blurred) {
        target.classList.toggle('user-invalid-fallback', !target.validity.valid);
        target.classList.toggle('user-valid-fallback', target.validity.valid);
      }
    }
    syncFieldAria(target, false);
  };

  const onInvalid = (e) => {
    const target = e.target;
    if (!supportsUserInvalid) {
      dirtyMap.set(target, { interacted: true, blurred: true });
      target.classList.add('user-invalid-fallback');
      target.classList.remove('user-valid-fallback');
    }
    syncFieldAria(target, false);
  };

  formEl.addEventListener('blur', onBlur, true);
  formEl.addEventListener('input', onInput);
  formEl.addEventListener('change', onBlur, true);
  formEl.addEventListener('invalid', onInvalid, true);

  return () => {
    formEl.removeEventListener('blur', onBlur, true);
    formEl.removeEventListener('input', onInput);
    formEl.removeEventListener('change', onBlur, true);
    formEl.removeEventListener('invalid', onInvalid, true);
  };
}
