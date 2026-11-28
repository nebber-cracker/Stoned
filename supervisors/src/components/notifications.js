/* ===========================
   Notification Panel & Real-Time Sync Engine — Supervisor Portal
   =========================== */

import { icon } from './icons.js';
import { apiCache } from '../api/client.js';

const isLocalHost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const API_BASE = isLocalHost ? 'http://localhost:8000/api' : '/api';

function getToken() {
  return localStorage.getItem('hireme_token');
}

async function apiNotif(method, path, body = null) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers, credentials: 'include' };
  if (body) opts.body = JSON.stringify(body);
  try {
    const res = await fetch(`${API_BASE}${path}`, opts);
    return res.ok ? res.json() : null;
  } catch { return null; }
}

const TYPE_CFG = {
  student_applied:                { ic: 'userPlus',        color: '#4A6CF7', defaultRoute: '#/interests' },
  company_accepted:               { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/interests' },
  company_rejected:               { ic: 'xCircle',          color: '#EF4444', defaultRoute: '#/interests' },
  endorsement_requested:          { ic: 'fileText',          color: '#F59E0B', defaultRoute: '#/interests' },
  ojt_confirmed:                  { ic: 'shieldCheck',      color: '#005930', defaultRoute: '#/trainees' },
  ojt_schedule_requested:         { ic: 'calendar',         color: '#D97706', defaultRoute: '#/trainees' },
  ojt_schedule_submitted:         { ic: 'calendar',         color: '#059669', defaultRoute: '#/trainees' },
  ojt_approved:                   { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/trainees' },
  endorsement_sent:               { ic: 'send',              color: '#10B981', defaultRoute: '#/trainees' },
  supervisor_rejected:            { ic: 'alertTriangle',     color: '#EF4444', defaultRoute: '#/trainees' },
  ojt_started:                    { ic: 'graduationCap',     color: '#8B5CF6', defaultRoute: '#/trainees' },
  student_time_in:                { ic: 'clock',            color: '#10B981', defaultRoute: '#/map' },
  student_time_out:               { ic: 'logOut',           color: '#6B7280', defaultRoute: '#/map' },
  trainee_absent:                 { ic: 'alertTriangle',    color: '#EF4444', defaultRoute: '#/trainees' },
  attendance_excused:             { ic: 'shieldCheck',      color: '#475569', defaultRoute: '#/trainees' },
  requirements_assigned:          { ic: 'folder',           color: '#0284C7', defaultRoute: '#/trainees' },
  requirements_verified:          { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/trainees' },
  requirements_revision:          { ic: 'alertTriangle',    color: '#EF4444', defaultRoute: '#/trainees' },
  requirements_submitted:         { ic: 'uploadCloud',      color: '#8B5CF6', defaultRoute: '#/trainees' },
  emergency_stoppage_filed:       { ic: 'alertTriangle',     color: '#EF4444', defaultRoute: '#/trainees' },
  company_clearance_submitted:    { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/trainees' },
  fit_to_work_uploaded:           { ic: 'fileText',          color: '#0284C7', defaultRoute: '#/trainees' },
  emergency_leave_approved:       { ic: 'shieldCheck',      color: '#0284C7', defaultRoute: '#/trainees' },
  emergency_withdrawal_finalized: { ic: 'alertTriangle',     color: '#EF4444', defaultRoute: '#/trainees' },
  ojt_evaluation_completed:       { ic: 'star',             color: '#10B981', defaultRoute: '#/evaluations' },
  ojt_evaluation_request:         { ic: 'star',             color: '#F59E0B', defaultRoute: '#/evaluations' },
  ojt_evaluation_reminder:        { ic: 'bell',             color: '#D97706', defaultRoute: '#/evaluations' },
  chat_message:                   { ic: 'messageCircle',    color: '#4A6CF7', defaultRoute: '' },
  admin_broadcast:                { ic: 'bell',             color: '#005930', defaultRoute: '#/' },
  announcement:                   { ic: 'bell',             color: '#005930', defaultRoute: '#/' },
};

function cfg(type) {
  return TYPE_CFG[type] || { ic: 'bell', color: '#005930', defaultRoute: '#/' };
}

function normalizeSupervisorRoute(rawRoute, notifType = '', notifData = {}) {
  if (notifType === 'chat_message') return '';
  const typeDefault = TYPE_CFG[notifType]?.defaultRoute || '';
  if (
    notifType === 'student_applied' ||
    notifType === 'company_accepted' ||
    notifType === 'company_rejected' ||
    notifType === 'endorsement_requested' ||
    notifType === 'student_time_in' ||
    notifType === 'student_time_out' ||
    notifType === 'trainee_absent' ||
    notifType === 'attendance_excused' ||
    notifType === 'ojt_evaluation_completed' ||
    notifType === 'ojt_evaluation_request' ||
    notifType === 'ojt_evaluation_reminder'
  ) {
    return typeDefault;
  }
  if ((notifType === 'fit_to_work_uploaded' || notifType === 'emergency_stoppage_filed') && notifData?.student_id) {
    return `#/trainees?student_id=${notifData.student_id}&action=review_emergency`;
  }
  const src = rawRoute || typeDefault || '#/';
  if (src.startsWith('http')) return src;
  let clean = src.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'dashboard' || clean === 'home') return '#/';
  return `#/${clean}`;
}

function navigateSupervisorNotification(actionUrl, notif = {}) {
  const nType = notif.type || '';
  if (nType === 'chat_message') {
    const convKey = notif.data?.conversation_key;
    if (typeof window.openChat === 'function') {
      window.openChat(convKey || undefined);
    }
    return;
  }
  if (!actionUrl) return;
  if (actionUrl.startsWith('#')) {
    window.location.hash = actionUrl;
  } else {
    window.location.href = actionUrl;
  }
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ── Synthesized Audio Cue ── */
function playNotifChime() {
  if (localStorage.getItem('sv-notif-sound') === 'false') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, ctx.currentTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.08);
    osc2.start(ctx.currentTime + 0.08);
    osc2.stop(ctx.currentTime + 0.35);
  } catch (_) {}
}

/* ── Toast Container & Display ── */
function ensureToastContainer() {
  let c = document.getElementById('hireme-toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'hireme-toast-container';
    document.body.appendChild(c);
  }
  return c;
}

function showToast(notif, onOpenAction) {
  if (localStorage.getItem('sv-notif-toast') === 'false') {
    playNotifChime();
    return;
  }
  const container = ensureToastContainer();
  playNotifChime();

  const c = cfg(notif.type);
  const rawRoute = notif.data?.route || notif.data?.action_url || c.defaultRoute || '';
  const actionUrl = normalizeSupervisorRoute(rawRoute, notif.type, notif.data || {});

  const toast = document.createElement('div');
  toast.className = 'hireme-toast';
  toast.innerHTML = `
    <div class="hireme-toast__icon" style="background:${c.color}1c;color:${c.color}">
      ${icon(c.ic, 18) || icon('bell', 18)}
    </div>
    <div class="hireme-toast__content">
      <div class="hireme-toast__title">${escapeHtml(notif.title)}</div>
      <div class="hireme-toast__msg">${escapeHtml(notif.message)}</div>
    </div>
    <button class="hireme-toast__close" aria-label="Close">${icon('x', 14)}</button>
  `;

  let timer = null;
  const dismiss = () => {
    clearTimeout(timer);
    toast.classList.remove('hireme-toast--visible');
    setTimeout(() => toast.remove(), 250);
  };

  toast.querySelector('.hireme-toast__close').addEventListener('click', (e) => {
    e.stopPropagation();
    dismiss();
  });

  toast.addEventListener('click', async (e) => {
    if (e.target.closest('.hireme-toast__close')) return;
    dismiss();
    await apiNotif('PATCH', `/notifications/${notif.id}/read`);
    if (onOpenAction) onOpenAction();
    navigateSupervisorNotification(actionUrl, notif);
  });

  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('hireme-toast--visible'));
  timer = setTimeout(dismiss, 6500);
}

/* ── Styles (injected once) ── */
function injectStyles() {
  if (document.getElementById('notif-styles')) return;
  const s = document.createElement('style');
  s.id = 'notif-styles';
  s.textContent = `
    .notif-panel {
      position: absolute;
      top: calc(100% + 10px);
      right: 0;
      width: 376px;
      max-width: calc(100vw - 20px);
      max-height: min(520px, calc(100dvh - 96px));
      background: var(--bg-elevated, #fff);
      border: 1px solid var(--border-default, #e5e7eb);
      border-radius: 16px;
      box-shadow: var(--shadow-xl, 0 12px 36px rgba(0,0,0,.18));
      z-index: 9999;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: notif-in .16s ease;
    }
    @media (max-width: 520px) {
      .notif-panel {
        position: fixed;
        top: calc(var(--navbar-height, 64px) + 8px);
        left: 10px;
        right: 10px;
        width: auto;
        max-width: none;
        max-height: calc(100dvh - var(--navbar-height, 64px) - 82px);
      }
    }
    @keyframes notif-in { from { opacity:0; transform:translateY(-6px) } }
    .notif-panel__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 13px 16px 11px;
      border-bottom: 1px solid var(--border-default, #e5e7eb);
      font-weight: 700;
      font-size: .92rem;
      color: var(--text-primary, #111);
      flex-shrink: 0;
    }
    .notif-panel__head-left {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .notif-panel__count-pill {
      font-size: 0.68rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 99px;
      background: var(--color-primary-bg, rgba(0,89,48,0.1));
      color: var(--color-primary, #005930);
    }
    .notif-panel__tabs {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      background: var(--bg-surface, #f8fafc);
      border-bottom: 1px solid var(--border-default, #e5e7eb);
      flex-shrink: 0;
    }
    .notif-tab-btn {
      padding: 4px 12px;
      border-radius: 99px;
      border: 1px solid var(--border-default, #e5e7eb);
      background: var(--bg-elevated, #fff);
      color: var(--text-secondary, #6b7280);
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .notif-tab-btn:hover {
      color: var(--text-primary);
      border-color: var(--border-strong);
    }
    .notif-tab-btn.is-active {
      background: var(--color-primary, #005930);
      border-color: var(--color-primary, #005930);
      color: #ffffff;
    }
    .notif-panel__mark-all {
      font-size: .74rem;
      font-weight: 600;
      color: var(--color-primary, #005930);
      background: none;
      border: none;
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 6px;
      transition: background 0.15s;
      white-space: nowrap;
    }
    .notif-panel__mark-all:hover { background: var(--color-primary-bg, rgba(0,89,48,.08)); }
    .notif-panel__list {
      overflow-y: auto;
      flex: 1;
    }
    .notif-item {
      display: flex;
      gap: 12px;
      padding: 12px 16px;
      cursor: pointer;
      border-bottom: 1px solid var(--border-subtle, #f3f4f6);
      transition: background .12s;
    }
    .notif-item:hover { background: var(--bg-hover, rgba(0,0,0,.03)); }
    .notif-item--unread { background: var(--color-primary-bg, rgba(0,89,48,.05)); }
    .notif-item--unread:hover { background: var(--color-primary-bg-strong, rgba(0,89,48,.1)); }
    .notif-icon {
      width: 36px; height: 36px;
      border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
    }
    .notif-body { flex: 1; min-width: 0; }
    .notif-title {
      font-weight: 600;
      font-size: .82rem;
      color: var(--text-primary, #111);
      margin-bottom: 2px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .notif-msg {
      font-size: .77rem;
      color: var(--text-secondary, #6b7280);
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .notif-time {
      font-size: .69rem;
      color: var(--text-tertiary, #9ca3af);
      margin-top: 4px;
    }
    .notif-unread-dot {
      width: 8px; height: 8px;
      background: var(--color-primary, #005930);
      border-radius: 50%;
      align-self: center;
      flex-shrink: 0;
    }
    .notif-empty {
      text-align: center;
      padding: 36px 16px;
      color: var(--text-secondary, #6b7280);
      font-size: .84rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .notif-badge {
      position: absolute;
      top: -4px; right: -4px;
      min-width: 17px; height: 17px;
      background: #EF4444;
      color: #fff;
      font-size: .62rem;
      font-weight: 700;
      border-radius: 9px;
      display: flex; align-items: center; justify-content: center;
      padding: 0 4px;
      pointer-events: none;
      box-shadow: 0 0 0 2px var(--bg-elevated, #fff);
      transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }
    .notif-badge-pulse {
      animation: notif-badge-pop 0.3s ease;
    }
    @keyframes notif-badge-pop {
      0% { transform: scale(1); }
      50% { transform: scale(1.35); }
      100% { transform: scale(1); }
    }

    /* ── Floating Toasts ── */
    #hireme-toast-container {
      position: fixed;
      top: calc(var(--navbar-height, 64px) + 14px);
      right: 18px;
      z-index: 100000;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
      width: min(380px, calc(100vw - 24px));
    }
    @media (max-width: 520px) {
      #hireme-toast-container {
        top: calc(var(--navbar-height, 64px) + 8px);
        left: 12px;
        right: 12px;
        width: auto;
      }
    }
    .hireme-toast {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 13px 15px;
      background: var(--bg-elevated, rgba(255, 255, 255, 0.98));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid var(--border-default, #e2e8f0);
      border-radius: 12px;
      box-shadow: var(--shadow-xl, 0 10px 28px -4px rgba(0,0,0,0.16));
      cursor: pointer;
      opacity: 0;
      transform: translateY(-16px) scale(0.96);
      transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .hireme-toast--visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    .hireme-toast__icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .hireme-toast__content {
      flex: 1;
      min-width: 0;
    }
    .hireme-toast__title {
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--text-primary, #0f172a);
      margin-bottom: 2px;
      line-height: 1.3;
    }
    .hireme-toast__msg {
      font-size: 0.77rem;
      color: var(--text-secondary, #475569);
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .hireme-toast__close {
      background: none;
      border: none;
      color: var(--text-tertiary, #94a3b8);
      cursor: pointer;
      padding: 4px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-left: 2px;
      transition: color 0.15s, background 0.15s;
    }
    .hireme-toast__close:hover {
      color: var(--text-primary);
      background: var(--bg-hover, rgba(0,0,0,0.06));
    }
  `;
  document.head.appendChild(s);
}

/* ── Main Exported Function ── */
export function initNotifications(triggerBtn) {
  injectStyles();

  let panel = null;
  let pollTimer = null;
  let latestNotifId = null;
  let lastCount = -1;
  let isSyncing = false;

  triggerBtn.style.position = 'relative';

  const dot = triggerBtn.querySelector('.navbar__notif-dot');
  if (dot) dot.style.display = 'none';

  let badge = triggerBtn.querySelector('.notif-badge');
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'notif-badge';
    badge.style.display = 'none';
    triggerBtn.appendChild(badge);
  }

  const notifChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hireme_notif_bus') : null;
  if (notifChannel) {
    notifChannel.onmessage = (e) => {
      const msg = e.data;
      if (msg?.type === 'SYNC_COUNT') {
        updateBadgeUI(msg.count);
      } else if (msg?.type === 'NOTIF_READ') {
        syncNotifications();
      }
    };
  }

  function updateBadgeUI(count) {
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.style.display = 'flex';
      if (lastCount !== -1 && count > lastCount) {
        badge.classList.remove('notif-badge-pulse');
        void badge.offsetWidth;
        badge.classList.add('notif-badge-pulse');
      }
    } else {
      badge.style.display = 'none';
    }
    lastCount = count;
  }

  function dispatchReactiveEvents(notifs) {
    if (!Array.isArray(notifs) || notifs.length === 0) return;
    window.dispatchEvent(new CustomEvent('hireme:notification-received', { detail: notifs }));

    const invalidationPatterns = new Set();

    notifs.forEach(n => {
      const t = n.type || '';
      if (t.includes('requirements_') || t.includes('endorsement') || t.includes('time_') || t.includes('ojt') || t.includes('pull_out') || t.includes('absent') || t.includes('attendance_')) {
        window.dispatchEvent(new CustomEvent('hireme:trainees-refresh', { detail: n }));
        invalidationPatterns.add('/supervisor/trainees*');
        invalidationPatterns.add('/supervisor/pull-out-requests*');
        invalidationPatterns.add('/supervisor/interests*');
        invalidationPatterns.add('/supervisor/monitoring*');
        invalidationPatterns.add('/supervisor/dashboard*');
        invalidationPatterns.add('/supervisor/analytics*');
      }
      if (t.includes('applied') || t.includes('accepted') || t.includes('rejected')) {
        invalidationPatterns.add('/supervisor/interests*');
        invalidationPatterns.add('/supervisor/trainees*');
        invalidationPatterns.add('/supervisor/dashboard*');
      }
      if (t.includes('evaluation')) {
        invalidationPatterns.add('/supervisor/evaluations*');
        invalidationPatterns.add('/supervisor/trainees*');
        invalidationPatterns.add('/supervisor/dashboard*');
      }
      if (t.includes('broadcast') || t.includes('announcement')) {
        invalidationPatterns.add('/supervisor/dashboard*');
      }
      if (t.includes('chat')) {
        window.dispatchEvent(new CustomEvent('hireme:chat-received', { detail: n }));
      }
    });

    if (invalidationPatterns.size > 0 && typeof apiCache?.invalidate === 'function') {
      apiCache.invalidate(Array.from(invalidationPatterns));
    }
  }

  async function syncNotifications() {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const url = latestNotifId !== null
        ? `/notifications/sync?since_id=${latestNotifId}`
        : '/notifications/sync';

      const res = await apiNotif('GET', url);
      if (!res || !res.success) return;

      const count = res.unread_count ?? 0;
      updateBadgeUI(count);

      if (latestNotifId === null) {
        latestNotifId = res.latest_id ?? 0;
        return;
      }

      latestNotifId = Math.max(latestNotifId, res.latest_id ?? latestNotifId);

      const newNotifs = Array.isArray(res.new_notifications) ? res.new_notifications : [];
      if (newNotifs.length > 0) {
        newNotifs.forEach(n => {
          showToast(n, () => syncNotifications());
          prependItemToPanel(n);
        });

        dispatchReactiveEvents(newNotifs);
        notifChannel?.postMessage({ type: 'SYNC_COUNT', count, latestId: latestNotifId });
      }
    } finally {
      isSyncing = false;
    }
  }

  function scheduleNextPoll(delay = 15000) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      await syncNotifications();
      const nextDelay = document.hidden ? 30000 : 15000;
      scheduleNextPoll(nextDelay);
    }, delay);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncNotifications();
      scheduleNextPoll(15000);
    } else {
      scheduleNextPoll(30000);
    }
  });

  window.addEventListener('focus', () => {
    syncNotifications();
  });

  function closePanel() {
    panel?.remove();
    panel = null;
  }

  function prependItemToPanel(n) {
    if (!panel) return;
    const listEl = panel.querySelector('#notif-list');
    if (!listEl) return;
    const emptyEl = listEl.querySelector('.notif-empty');
    if (emptyEl) emptyEl.remove();

    const c = cfg(n.type);
    const rawRoute = n.data?.route || n.data?.action_url || c.defaultRoute || '';
    const actionUrl = normalizeSupervisorRoute(rawRoute, n.type, n.data || {});

    const row = document.createElement('div');
    row.className = `notif-item ${n.is_read ? '' : 'notif-item--unread'}`;
    row.dataset.id = n.id;
    row.dataset.action = actionUrl;
    row.dataset.type = n.type || '';
    if (n.data?.conversation_key) row.dataset.convKey = n.data.conversation_key;
    row.innerHTML = `
      <div class="notif-icon" style="background:${c.color}18;color:${c.color}">${icon(c.ic, 17) || icon('bell', 17)}</div>
      <div class="notif-body">
        <div class="notif-title">${escapeHtml(n.title)}</div>
        <div class="notif-msg">${escapeHtml(n.message)}</div>
        <div class="notif-time">${escapeHtml(n.created_at || 'Just now')}</div>
      </div>
      ${!n.is_read ? '<div class="notif-unread-dot"></div>' : ''}
    `;

    attachItemClick(row);
    listEl.prepend(row);
  }

  function attachItemClick(el) {
    el.addEventListener('click', async () => {
      const id = el.dataset.id;
      const actionUrl = el.dataset.action;
      const nType = el.dataset.type || '';
      const convKey = el.dataset.convKey || '';
      el.classList.remove('notif-item--unread');
      el.querySelector('.notif-unread-dot')?.remove();
      await apiNotif('PATCH', `/notifications/${id}/read`);
      syncNotifications();
      notifChannel?.postMessage({ type: 'NOTIF_READ', id });
      closePanel();
      navigateSupervisorNotification(actionUrl, {
        type: nType,
        data: convKey ? { conversation_key: convKey } : {},
      });
    });
  }

  let allNotifications = [];
  let activeNotifFilter = 'all';

  async function openPanel() {
    if (panel) { closePanel(); return; }

    activeNotifFilter = 'all';
    panel = document.createElement('div');
    panel.className = 'notif-panel';
    panel.innerHTML = `
      <div class="notif-panel__head">
        <div class="notif-panel__head-left">
          ${icon('bell', 15)} <span>Notifications</span>
          <span class="notif-panel__count-pill" id="notif-unread-pill" style="display:none;">0 unread</span>
        </div>
        <button class="notif-panel__mark-all" id="notif-mark-all">Mark all read</button>
      </div>
      <div class="notif-panel__tabs">
        <button type="button" class="notif-tab-btn is-active" data-notif-filter="all">All</button>
        <button type="button" class="notif-tab-btn" data-notif-filter="unread">Unread</button>
      </div>
      <div class="notif-panel__list" id="notif-list">
        <div class="notif-empty">${icon('clock', 18)}<span>Loading…</span></div>
      </div>
    `;

    const wrap = triggerBtn.closest('.navbar__right') || triggerBtn.parentElement;
    wrap.style.position = 'relative';
    wrap.appendChild(panel);

    panel.querySelectorAll('.notif-tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeNotifFilter = btn.dataset.notifFilter;
        panel.querySelectorAll('.notif-tab-btn').forEach(b => b.classList.toggle('is-active', b.dataset.notifFilter === activeNotifFilter));
        renderList(allNotifications);
      });
    });

    panel.querySelector('#notif-mark-all').addEventListener('click', async (e) => {
      e.stopPropagation();
      await apiNotif('PATCH', '/notifications/read-all');
      badge.style.display = 'none';
      allNotifications = allNotifications.map(n => ({ ...n, is_read: true }));
      renderList(allNotifications);
      syncNotifications();
      notifChannel?.postMessage({ type: 'NOTIF_READ' });
      loadNotifications();
    });

    setTimeout(() => {
      document.addEventListener('click', function handler(e) {
        if (!panel?.contains(e.target) && e.target !== triggerBtn) {
          closePanel();
          document.removeEventListener('click', handler);
        }
      });
    }, 0);

    await loadNotifications();
  }

  async function loadNotifications() {
    const res = await apiNotif('GET', '/notifications');
    allNotifications = res?.data ?? [];
    renderList(allNotifications);
  }

  function renderList(list) {
    const listEl = panel?.querySelector('#notif-list');
    const unreadPill = panel?.querySelector('#notif-unread-pill');
    if (!listEl) return;

    const unreadCount = list.filter(n => !n.is_read).length;
    if (unreadPill) {
      if (unreadCount > 0) {
        unreadPill.textContent = `${unreadCount} unread`;
        unreadPill.style.display = 'inline-flex';
      } else {
        unreadPill.style.display = 'none';
      }
    }

    const filtered = activeNotifFilter === 'unread' ? list.filter(n => !n.is_read) : list;

    if (!filtered.length) {
      const emptyMsg = activeNotifFilter === 'unread' ? 'You are all caught up!' : 'No notifications yet.';
      listEl.innerHTML = `<div class="notif-empty">${icon(activeNotifFilter === 'unread' ? 'checkCircle' : 'bellOff', 22)}<span>${emptyMsg}</span></div>`;
      return;
    }

    listEl.innerHTML = filtered.map(n => {
      const c = cfg(n.type);
      const rawRoute = n.data?.route || n.data?.action_url || c.defaultRoute || '';
      const actionUrl = normalizeSupervisorRoute(rawRoute, n.type, n.data || {});
      const convAttr = n.data?.conversation_key ? `data-conv-key="${escapeHtml(n.data.conversation_key)}"` : '';
      return `
        <div class="notif-item ${n.is_read ? '' : 'notif-item--unread'}" data-id="${n.id}" data-type="${escapeHtml(n.type || '')}" ${convAttr} data-action="${actionUrl}">
          <div class="notif-icon" style="background:${c.color}18;color:${c.color}">${icon(c.ic, 17) || icon('bell', 17)}</div>
          <div class="notif-body">
            <div class="notif-title">${escapeHtml(n.title)}</div>
            <div class="notif-msg">${escapeHtml(n.message)}</div>
            <div class="notif-time">${escapeHtml(n.created_at)}</div>
          </div>
          ${!n.is_read ? '<div class="notif-unread-dot"></div>' : ''}
        </div>`;
    }).join('');

    listEl.querySelectorAll('.notif-item').forEach(attachItemClick);
  }

  triggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('hireme:close-popovers', { detail: { except: 'notif' } }));
    openPanel();
  });

  window.addEventListener('hireme:close-popovers', (e) => {
    if (e.detail?.except !== 'notif') {
      closePanel();
    }
  });

  syncNotifications();
  scheduleNextPoll(15000);
}
