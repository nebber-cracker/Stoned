/* ===========================
   Notification Panel & Real-Time Sync Engine — Shared Component
   Used by: main (student), company, supervisors portals
   =========================== */

import { icon } from './icons.js';
import { apiCache } from '../api/client.js';
import { createVisibilityPoller } from '@shared/visibility-poller.js';

const API_BASE = 'http://localhost:8000/api';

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
  student_applied:                { ic: 'userPlus',        color: '#4A6CF7', defaultRoute: '#/applications' },
  ojt_invitation_received:        { ic: 'send',            color: '#7C3AED', defaultRoute: '#/applications' },
  ojt_invite_expired:             { ic: 'clock',           color: '#64748B', defaultRoute: '#/applications' },
  ojt_invite_withdrawn:           { ic: 'alertCircle',     color: '#64748B', defaultRoute: '#/applications' },
  job_invitation_received:        { ic: 'send',            color: '#7C3AED', defaultRoute: '#/applications' },
  job_invite_expired:             { ic: 'clock',           color: '#64748B', defaultRoute: '#/applications' },
  job_invite_withdrawn:           { ic: 'alertCircle',     color: '#64748B', defaultRoute: '#/applications' },
  application_rejected:           { ic: 'xCircle',          color: '#EF4444', defaultRoute: '#/applications' },
  company_accepted:               { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/applications' },
  company_rejected:               { ic: 'xCircle',          color: '#EF4444', defaultRoute: '#/applications' },
  offer_accepted:                 { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/applications' },
  offer_rejected:                 { ic: 'xCircle',          color: '#EF4444', defaultRoute: '#/applications' },
  ojt_approved:                   { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/ojt-tracker' },
  ojt_confirmed:                  { ic: 'shieldCheck',      color: '#005930', defaultRoute: '#/ojt-tracker' },
  ojt_schedule_updated:           { ic: 'calendar',         color: '#005930', defaultRoute: '#/ojt-tracker' },
  interview_scheduled:            { ic: 'calendar',        color: '#D97706', defaultRoute: '#/interview' },
  interview_rescheduled:          { ic: 'clock',           color: '#D97706', defaultRoute: '#/interview' },
  interview_cancelled:            { ic: 'xCircle',          color: '#EF4444', defaultRoute: '#/interview' },
  endorsement_requested:          { ic: 'fileText',          color: '#F59E0B', defaultRoute: '#/applications' },
  endorsement_sent:               { ic: 'send',              color: '#10B981', defaultRoute: '#/applications' },
  supervisor_rejected:            { ic: 'alertTriangle',     color: '#EF4444', defaultRoute: '#/applications' },
  ojt_started:                    { ic: 'graduationCap',     color: '#8B5CF6', defaultRoute: '#/ojt-tracker' },
  student_time_in:                { ic: 'clock',            color: '#10B981', defaultRoute: '#/ojt-tracker' },
  student_time_out:               { ic: 'logOut',           color: '#6B7280', defaultRoute: '#/ojt-tracker' },
  attendance_absent:              { ic: 'alertTriangle',    color: '#EF4444', defaultRoute: '#/ojt-tracker' },
  attendance_excused:             { ic: 'shieldCheck',      color: '#475569', defaultRoute: '#/ojt-tracker' },
  requirements_assigned:          { ic: 'folder',           color: '#0284C7', defaultRoute: '#/portfolio' },
  requirements_verified:          { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/portfolio' },
  requirements_revision:          { ic: 'alertTriangle',    color: '#EF4444', defaultRoute: '#/portfolio' },
  requirements_submitted:         { ic: 'uploadCloud',      color: '#8B5CF6', defaultRoute: '#/portfolio' },
  emergency_leave_approved:       { ic: 'shieldCheck',      color: '#0284C7', defaultRoute: '#/ojt-tracker' },
  emergency_withdrawal_finalized: { ic: 'alertTriangle',    color: '#EF4444', defaultRoute: '#/portfolio' },
  emergency_request_rejected:     { ic: 'alertCircle',      color: '#EF4444', defaultRoute: '#/ojt-tracker' },
  fit_to_work_cleared:            { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/ojt-tracker' },
  consultation_requested:         { ic: 'messageCircle',    color: '#D97706', defaultRoute: '#/ojt-tracker' },
  student_eligible_graduation:    { ic: 'award',            color: '#10B981', defaultRoute: '#/portfolio' },
  graduation_promotion:           { ic: 'award',            color: '#10B981', defaultRoute: '#/alumni' },
  alumni_registration:            { ic: 'award',            color: '#4F46E5', defaultRoute: '#/alumni' },
  ojt_evaluation_completed:       { ic: 'checkCircle',      color: '#10B981', defaultRoute: '#/portfolio' },
  ojt_evaluation_request:         { ic: 'fileText',         color: '#D97706', defaultRoute: '#/portfolio' },
  ojt_evaluation_reminder:        { ic: 'clock',            color: '#D97706', defaultRoute: '#/portfolio' },
  ojt_evaluation_sent:            { ic: 'send',             color: '#10B981', defaultRoute: '#/portfolio' },
  ojt_required_hours_updated:     { ic: 'clock',            color: '#0284C7', defaultRoute: '#/ojt-tracker' },
  moa_approved:                   { ic: 'shieldCheck',      color: '#10B981', defaultRoute: '#/portfolio' },
  moa_request:                    { ic: 'fileText',         color: '#0284C7', defaultRoute: '#/portfolio' },
  chat_message:                   { ic: 'messageCircle',    color: '#4A6CF7', defaultRoute: '#/chat' },
  admin_broadcast:                { ic: 'bell',             color: '#005930', defaultRoute: '#/' },
  announcement:                   { ic: 'bell',             color: '#005930', defaultRoute: '#/' },
};

function cfg(type) {
  return TYPE_CFG[type] || { ic: 'bell', color: '#005930', defaultRoute: '#/' };
}

function normalizeStudentRoute(rawRoute, notifType = '') {
  const fallback = cfg(notifType).defaultRoute || '#/';
  const src = (rawRoute || fallback).trim();
  if (!src) return '#/';
  if (src.startsWith('http')) return src;

  const clean = src.replace(/^#\/?/, '').replace(/^\//, '');
  if (!clean || clean === 'home' || clean === 'dashboard') return '#/';
  if (clean === 'interviews') return '#/interview';
  if (clean === 'ojt' && ['ojt_started', 'ojt_confirmed', 'ojt_approved', 'student_time_in', 'student_time_out', 'attendance_absent', 'attendance_excused', 'emergency_leave_approved', 'emergency_request_rejected', 'fit_to_work_cleared', 'consultation_requested'].includes(notifType)) {
    return '#/ojt-tracker';
  }
  return `#/${clean}`;
}

function navigateStudentNotification(actionUrl, notif = null) {
  if (notif) {
    window.dispatchEvent(new CustomEvent('hireme:notification-clicked', { detail: notif }));
  }
  if (notif?.type === 'chat_message' || actionUrl === '#/chat') {
    const convKey = notif?.data?.conversation_key || '';
    if (typeof window.openChat === 'function') {
      window.openChat(convKey);
      return;
    }
  }
  if (!actionUrl) return;
  if (actionUrl.startsWith('#')) {
    if (window.location.hash === actionUrl) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
      window.location.hash = actionUrl;
    }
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

/* ── Subtle Synthesized Audio Chime (No External Audio Assets) ── */
function playNotifChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.08); // D6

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
  const container = ensureToastContainer();
  playNotifChime();

  const c = cfg(notif.type);
  const rawRoute = notif.data?.route || notif.data?.action_url || c.defaultRoute || '';
  const actionUrl = normalizeStudentRoute(rawRoute, notif.type);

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
    navigateStudentNotification(actionUrl, notif);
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
      top: calc(100% + 8px);
      right: 0;
      width: min(370px, calc(100vw - 24px));
      max-height: min(480px, calc(100dvh - var(--navbar-height, 64px) - 24px));
      background: var(--bg-elevated, var(--bg-card, #fff));
      border: 1px solid var(--border-default, #e5e7eb);
      border-radius: 14px;
      box-shadow: var(--shadow-xl, 0 12px 36px rgba(0,0,0,.15));
      z-index: 9999;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: notif-in .15s ease;
    }
    @keyframes notif-in { from { opacity:0; transform:translateY(-6px) } }
    .notif-panel__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 16px 10px;
      border-bottom: 1px solid var(--border-default, #e5e7eb);
      font-weight: 700;
      font-size: .92rem;
      color: var(--text-primary, #111);
      flex-shrink: 0;
    }
    .notif-panel__count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 20px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--color-primary-bg, rgba(0,89,48,.1));
      color: var(--color-primary, #005930);
      font-size: .7rem;
      font-weight: 700;
    }
    [data-theme="dark"] .notif-panel__count {
      color: #4ade80;
      background: rgba(74, 222, 128, 0.16);
    }
    .notif-panel__mark-all {
      font-size: .75rem;
      font-weight: 600;
      color: var(--color-primary, #005930);
      background: none;
      border: none;
      cursor: pointer;
      padding: 4px 9px;
      border-radius: 6px;
      transition: background 0.15s;
      white-space: nowrap;
    }
    .notif-panel__mark-all:hover { background: var(--color-primary-bg, rgba(0,89,48,.08)); }
    [data-theme="dark"] .notif-panel__mark-all { color: #4ade80; }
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
    .notif-item:hover { background: var(--surface-hover, rgba(0,0,0,.03)); }
    .notif-item--unread { background: var(--color-primary-bg, rgba(0,89,48,.04)); }
    .notif-item--unread:hover { background: var(--color-primary-bg-strong, rgba(0,89,48,.08)); }
    .notif-icon {
      width: 36px; height: 36px;
      border-radius: 50%;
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
      font-size: .78rem;
      color: var(--text-secondary, #6b7280);
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .notif-time {
      font-size: .7rem;
      color: var(--text-tertiary, #9ca3af);
      margin-top: 3px;
    }
    .notif-unread-dot {
      width: 7px; height: 7px;
      background: var(--color-primary, #005930);
      border-radius: 50%;
      align-self: center;
      flex-shrink: 0;
    }
    [data-theme="dark"] .notif-unread-dot { background: #4ade80; }
    .notif-empty {
      text-align: center;
      padding: 36px 16px;
      color: var(--text-secondary, #6b7280);
      font-size: .85rem;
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
      top: calc(var(--navbar-height, 64px) + 12px);
      right: 20px;
      z-index: 100000;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
      max-width: min(380px, calc(100vw - 24px));
      width: calc(100vw - 36px);
    }
    .hireme-toast {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 16px;
      background: var(--bg-elevated, #ffffff);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid var(--border-default, #e2e8f0);
      border-radius: 12px;
      box-shadow: var(--shadow-xl, 0 10px 28px -4px rgba(0,0,0,0.14), 0 4px 12px -2px rgba(0,0,0,0.06));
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
      font-size: 0.86rem;
      font-weight: 700;
      color: var(--text-primary, #0f172a);
      margin-bottom: 2px;
      line-height: 1.3;
    }
    .hireme-toast__msg {
      font-size: 0.78rem;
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
      color: var(--text-primary, #0f172a);
      background: var(--surface-hover, rgba(0,0,0,0.06));
    }
    @media (max-width: 576px) {
      .notif-panel {
        position: fixed;
        top: calc(var(--navbar-height, 64px) + 6px);
        left: 10px;
        right: 10px;
        width: auto;
        max-height: calc(100dvh - var(--navbar-height, 64px) - 82px);
      }
      #hireme-toast-container {
        top: calc(var(--navbar-height, 64px) + 8px);
        left: 10px;
        right: 10px;
        width: auto;
        max-width: none;
      }
    }
  `;
  document.head.appendChild(s);
}

/* ── Main Exported Function ── */
export function initNotifications(triggerBtn) {
  injectStyles();

  let panel = null;
  let latestNotifId = null;
  let lastCount = -1;
  let isSyncing = false;

  // Make button relative for badge positioning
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

  // Cross-Tab Broadcast Channel
  const notifChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hireme_notif_bus') : null;
  if (notifChannel) {
    notifChannel.onmessage = (e) => {
      const msg = e.data;
      if (msg?.type === 'SYNC_COUNT') {
        updateBadgeUI(msg.count);
      } else if (msg?.type === 'NOTIF_READ') {
        syncNotifications();
      } else if (msg?.type === 'GRADUATED_PROMOTED') {
        window.dispatchEvent(new CustomEvent('hireme:graduated-promoted', { detail: msg.notif }));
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
    const panelCount = panel?.querySelector('#notif-panel-count');
    if (panelCount) {
      panelCount.textContent = count > 99 ? '99+' : String(count);
      panelCount.style.display = count > 0 ? 'inline-flex' : 'none';
    }
    lastCount = count;
  }

  // Global Event Dispatcher based on notification type
  function dispatchReactiveEvents(notifs) {
    if (!Array.isArray(notifs) || notifs.length === 0) return;
    window.dispatchEvent(new CustomEvent('hireme:notification-received', { detail: notifs }));

    const invalidationPatterns = new Set();

    notifs.forEach(n => {
      const t = n.type || '';
      if (t.startsWith('requirements_')) {
        window.dispatchEvent(new CustomEvent('hireme:requirements-updated', { detail: n }));
        invalidationPatterns.add('/student/requirements*');
        invalidationPatterns.add('/student/portfolio*');
        invalidationPatterns.add('/student/employment-status*');
        invalidationPatterns.add('/ojt/postings*');
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('applied') || t.includes('accepted') || t.includes('rejected') || t.includes('offered') || t.includes('reviewed')) {
        window.dispatchEvent(new CustomEvent('hireme:applications-refresh', { detail: n }));
        window.dispatchEvent(new CustomEvent('hireme:applications-updated', { detail: n }));
        invalidationPatterns.add('/student/applications*');
        invalidationPatterns.add('/ojt/my-interests*');
        invalidationPatterns.add('/student/jobs*');
        invalidationPatterns.add('/student/ojt-tracker*');
        invalidationPatterns.add('/student/employment-status*');
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('interview')) {
        window.dispatchEvent(new CustomEvent('hireme:interviews-updated', { detail: n }));
        invalidationPatterns.add('/student/interviews*');
        invalidationPatterns.add('/student/applications*');
        invalidationPatterns.add('/ojt/my-interests*');
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('ojt') || t.includes('endorsement') || t.includes('time_') || t.includes('evaluation') || t.includes('pull_out') || t.includes('absent') || t.includes('attendance_')) {
        window.dispatchEvent(new CustomEvent('hireme:ojt-updated', { detail: n }));
        window.dispatchEvent(new CustomEvent('hireme:trainees-refresh', { detail: n }));
        invalidationPatterns.add('/student/ojt-tracker*');
        invalidationPatterns.add('/student/ojt-pull-out*');
        invalidationPatterns.add('/student/evaluation*');
        invalidationPatterns.add('/student/employment-status*');
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('graduation') || t.includes('alumni')) {
        window.dispatchEvent(new CustomEvent('hireme:graduated-promoted', { detail: n }));
        invalidationPatterns.add('/auth/me*');
        invalidationPatterns.add('/student/portfolio*');
        invalidationPatterns.add('/student/employment-status*');
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('broadcast') || t.includes('announcement')) {
        invalidationPatterns.add('/student/dashboard*');
      }
      if (t.includes('chat')) {
        window.dispatchEvent(new CustomEvent('hireme:chat-received', { detail: n }));
      }
    });

    if (invalidationPatterns.size > 0 && typeof apiCache?.invalidate === 'function') {
      apiCache.invalidate(Array.from(invalidationPatterns));
    }
  }

  // Fast Delta Sync Engine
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

      // On initial sync, record latest ID without triggering toasts for historic items
      if (latestNotifId === null) {
        latestNotifId = res.latest_id ?? 0;
        return;
      }

      latestNotifId = Math.max(latestNotifId, res.latest_id ?? latestNotifId);

      const newNotifs = Array.isArray(res.new_notifications) ? res.new_notifications : [];
      if (newNotifs.length > 0) {
        newNotifs.forEach(n => {
          if (n.type === 'graduation_promotion' || (n.type || '').includes('graduation')) {
            notifChannel?.postMessage({ type: 'GRADUATED_PROMOTED', notif: n });
          }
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

  const poller = createVisibilityPoller(syncNotifications, { intervalMs: 45000 });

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
    const actionUrl = normalizeStudentRoute(rawRoute, n.type);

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
      navigateStudentNotification(actionUrl, { type: nType, data: convKey ? { conversation_key: convKey } : {} });
    });
  }

  async function openPanel() {
    if (panel) { closePanel(); return; }

    panel = document.createElement('div');
    panel.className = 'notif-panel';
    panel.innerHTML = `
      <div class="notif-panel__head">
        <div style="display:flex;align-items:center;gap:6px;">
          ${icon('bell', 15)} <span>Notifications</span>
          <span class="notif-panel__count" id="notif-panel-count" style="${lastCount > 0 ? '' : 'display:none;'}">${lastCount > 99 ? '99+' : Math.max(0, lastCount)}</span>
        </div>
        <button class="notif-panel__mark-all" id="notif-mark-all">Mark all read</button>
      </div>
      <div class="notif-panel__list" id="notif-list">
        <div class="notif-empty">${icon('clock', 18)}<br>Loading…</div>
      </div>
    `;

    const wrap = triggerBtn.closest('.navbar__right') || triggerBtn.parentElement;
    wrap.style.position = 'relative';
    wrap.appendChild(panel);

    panel.querySelector('#notif-mark-all').addEventListener('click', async (e) => {
      e.stopPropagation();
      await apiNotif('PATCH', '/notifications/read-all');
      badge.style.display = 'none';
      renderList([]);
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
    const list = res?.data ?? [];
    renderList(list);
  }

  function renderList(list) {
    const listEl = panel?.querySelector('#notif-list');
    if (!listEl) return;

    if (!list.length) {
      listEl.innerHTML = `<div class="notif-empty">${icon('bellOff', 22)}<br>No notifications yet.</div>`;
      return;
    }

    listEl.innerHTML = list.map(n => {
      const c = cfg(n.type);
      const rawRoute = n.data?.route || n.data?.action_url || c.defaultRoute || '';
      const actionUrl = normalizeStudentRoute(rawRoute, n.type);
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
    openPanel();
  });

  // Initial sync & visibility-aware polling
  poller.start();
}
