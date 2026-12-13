/* ==========================================================================
   Unified UI Feedback, Confirmation Dialog & Supervisor Settings Modal
   ========================================================================== */

import { icon } from './icons.js';
import { getState, setState } from '../store.js';

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensureToastStack() {
  let stack = document.getElementById('sup-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'sup-toast-stack';
    stack.className = 'sup-toast-stack';
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  return stack;
}

/**
 * Clean, accessible, theme-aware Toast notification.
 */
export function showToast(message, type = 'success', { duration = 4200, title = '' } = {}) {
  const stack = ensureToastStack();
  const cfg = {
    success: { ic: 'checkCircle', cls: 'sup-toast--success', label: title || 'Success' },
    error:   { ic: 'alertTriangle', cls: 'sup-toast--error', label: title || 'Action Required' },
    warning: { ic: 'alertCircle', cls: 'sup-toast--warning', label: title || 'Notice' },
    info:    { ic: 'info', cls: 'sup-toast--info', label: title || 'Update' },
  }[type] || { ic: 'info', cls: 'sup-toast--info', label: title || 'Update' };

  const toast = document.createElement('div');
  toast.className = `sup-toast ${cfg.cls}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <div class="sup-toast__icon">${icon(cfg.ic, 18)}</div>
    <div class="sup-toast__body">
      <div class="sup-toast__title">${esc(cfg.label)}</div>
      <div class="sup-toast__msg">${esc(message)}</div>
    </div>
    <button type="button" class="sup-toast__close" aria-label="Dismiss notification">
      ${icon('x', 14)}
    </button>
  `;

  const dismiss = () => {
    toast.classList.remove('sup-toast--in');
    setTimeout(() => toast.remove(), 220);
  };

  toast.querySelector('.sup-toast__close')?.addEventListener('click', dismiss);
  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('sup-toast--in'));

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }
  return dismiss;
}

if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

/**
 * Clean, theme-aware Confirmation Dialog (replaces window.confirm).
 */
export function showConfirmDialog({
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'primary', // 'primary' | 'danger' | 'warning'
} = {}) {
  return new Promise((resolve) => {
    const existing = document.getElementById('sup-confirm-overlay');
    if (existing) existing.remove();

    const isDanger = variant === 'danger' || variant === 'error';
    const isWarn = variant === 'warning';
    const icName = isDanger ? 'alertTriangle' : isWarn ? 'alertCircle' : 'checkCircle';
    const btnClass = isDanger ? 'btn--error' : isWarn ? 'btn--warning' : 'btn--primary';

    const overlay = document.createElement('div');
    overlay.id = 'sup-confirm-overlay';
    overlay.className = 'modal-backdrop sup-confirm-backdrop';
    overlay.innerHTML = `
      <div class="modal sup-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="sup-confirm-title">
        <div class="sup-confirm-modal__header">
          <div class="sup-confirm-modal__icon ${isDanger ? 'is-danger' : isWarn ? 'is-warning' : 'is-primary'}">
            ${icon(icName, 20)}
          </div>
          <div class="sup-confirm-modal__titles">
            <h3 class="sup-confirm-modal__title" id="sup-confirm-title">${esc(title)}</h3>
          </div>
          <button type="button" class="modal__close" id="sup-confirm-x" aria-label="Close">
            ${icon('x', 16)}
          </button>
        </div>
        <div class="sup-confirm-modal__body">
          <p class="sup-confirm-modal__msg">${esc(message)}</p>
        </div>
        <div class="sup-confirm-modal__footer">
          <button type="button" class="btn btn--outline btn--sm" id="sup-confirm-cancel">${esc(cancelText)}</button>
          <button type="button" class="btn ${btnClass} btn--sm" id="sup-confirm-ok">${esc(confirmText)}</button>
        </div>
      </div>
    `;

    const finish = (result) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') finish(false);
    };
    document.addEventListener('keydown', onKey);

    overlay.querySelector('#sup-confirm-x')?.addEventListener('click', () => finish(false));
    overlay.querySelector('#sup-confirm-cancel')?.addEventListener('click', () => finish(false));
    overlay.querySelector('#sup-confirm-ok')?.addEventListener('click', () => finish(true));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });

    document.body.appendChild(overlay);
    overlay.querySelector('#sup-confirm-ok')?.focus();
  });
}

/**
 * Supervisor Portal Preferences & Settings Modal.
 */
export function openSettingsModal() {
  const existing = document.getElementById('sup-settings-overlay');
  if (existing) existing.remove();

  const user = getState('user') || {};
  const currentTheme = getState('ui.theme') || 'light';
  const soundEnabled = localStorage.getItem('sv-notif-sound') !== 'false';
  const toastEnabled = localStorage.getItem('sv-notif-toast') !== 'false';

  const overlay = document.createElement('div');
  overlay.id = 'sup-settings-overlay';
  overlay.className = 'modal-backdrop';
  overlay.style.zIndex = '10080';

  overlay.innerHTML = `
    <div class="modal modal--scrollable sup-settings-modal" role="dialog" aria-modal="true" aria-labelledby="sup-settings-title">
      <div class="modal__header">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="sup-confirm-modal__icon is-primary">
            ${icon('settings', 19)}
          </div>
          <div>
            <h3 class="modal__title" id="sup-settings-title">OJT Coordinator Portal Settings</h3>
            <p class="text-xs text-secondary" style="margin:2px 0 0;">Manage appearance, notifications, and coordinator preferences</p>
          </div>
        </div>
        <button type="button" class="modal__close" id="sup-settings-close" aria-label="Close">
          ${icon('x', 18)}
        </button>
      </div>

      <div class="modal__body" style="display:flex;flex-direction:column;gap:18px;">
        <!-- Coordinator Identity Card -->
        <div class="sup-settings-profile">
          <div class="sup-settings-profile__avatar">${esc(user.initials || 'SP')}</div>
          <div class="sup-settings-profile__info">
            <div class="sup-settings-profile__name">${esc(user.name || 'OJT Coordinator')}</div>
            <div class="sup-settings-profile__meta">
              ${esc(user.course ? `${user.course} Program Coordinator` : (user.role || 'OJT Coordinator'))}
              ${user.department ? ` · ${esc(user.department)}` : ''}
            </div>
            ${user.email ? `<div class="sup-settings-profile__email">${icon('mail', 12)} ${esc(user.email)}</div>` : ''}
          </div>
        </div>

        <!-- Appearance -->
        <div class="sup-settings-section">
          <div class="sup-settings-section__title">Appearance</div>
          <div class="sup-theme-picker">
            <button type="button" class="sup-theme-opt ${currentTheme === 'light' ? 'is-active' : ''}" data-theme-choice="light">
              ${icon('sun', 16)}
              <span>Light Mode</span>
            </button>
            <button type="button" class="sup-theme-opt ${currentTheme === 'dark' ? 'is-active' : ''}" data-theme-choice="dark">
              ${icon('moon', 16)}
              <span>Dark Mode</span>
            </button>
          </div>
        </div>

        <!-- Notification Preferences -->
        <div class="sup-settings-section">
          <div class="sup-settings-section__title">Alerts &amp; Notifications</div>
          <label class="sup-switch-row">
            <div>
              <div class="sup-switch-row__label">Real-Time Floating Toasts</div>
              <div class="sup-switch-row__desc">Display live pop-up alerts for trainee check-ins, requirements, and requests</div>
            </div>
            <input type="checkbox" class="sup-switch" id="sup-pref-toast" ${toastEnabled ? 'checked' : ''} />
          </label>
          <label class="sup-switch-row">
            <div>
              <div class="sup-switch-row__label">Notification Chime Sound</div>
              <div class="sup-switch-row__desc">Play a subtle audio chime when new coordinator alerts arrive</div>
            </div>
            <input type="checkbox" class="sup-switch" id="sup-pref-sound" ${soundEnabled ? 'checked' : ''} />
          </label>
        </div>
      </div>

      <div class="modal__footer">
        <button type="button" class="btn btn--primary btn--sm" id="sup-settings-done">
          ${icon('check', 14)} Done
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#sup-settings-close')?.addEventListener('click', close);
  overlay.querySelector('#sup-settings-done')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  overlay.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.themeChoice;
      setState('ui.theme', next);
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('sv-theme', next);
      const navThemeBtn = document.getElementById('theme-toggle');
      if (navThemeBtn) {
        navThemeBtn.innerHTML = next === 'dark' ? icon('sun', 18) : icon('moon', 18);
      }
      overlay.querySelectorAll('[data-theme-choice]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.themeChoice === next);
      });
      showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode`, 'info', { duration: 2200 });
    });
  });

  overlay.querySelector('#sup-pref-toast')?.addEventListener('change', (e) => {
    localStorage.setItem('sv-notif-toast', e.target.checked ? 'true' : 'false');
    showToast(`Floating alert toasts ${e.target.checked ? 'enabled' : 'muted'}`, 'info', { duration: 2200 });
  });

  overlay.querySelector('#sup-pref-sound')?.addEventListener('change', (e) => {
    localStorage.setItem('sv-notif-sound', e.target.checked ? 'true' : 'false');
    showToast(`Notification chime ${e.target.checked ? 'enabled' : 'muted'}`, 'info', { duration: 2200 });
  });
}
