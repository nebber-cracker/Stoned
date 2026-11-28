/* ===========================
   My Trainees Page — Supervisor Portal
   Senior UI/UX Redesign — Modern Enterprise Data Table
   =========================== */

import { icon } from '../components/icons.js';
import { apiGet, apiPost, apiCache, storageUrl } from '../api/client.js';
import { getState } from '../store.js';
import { openStudentImportModal } from '../components/student-import-modal.js';
import { openAssignRequirementsModal, openReviewRequirementsModal } from '../components/requirements-modal.js';
import { openReviewEmergencyModal } from '../components/review-emergency-modal.js';
import { openReviewPullOutModal } from '../components/review-pullout-modal.js';
import { openScheduleRequestModal } from '../components/schedule-request-modal.js';
import { openSupervisorHoursModal, openEditSupervisorHourModal, openDeleteSupervisorHourConfirm } from '../components/supervisor-hours-modal.js';
import { openDtrPrintModal } from '@shared/dtr-print-modal.js';
import { showToast } from '../components/ui-feedback.js';

const REAL = v => v && v !== '—' && v !== '';
const fmtHrs = v => {
  const n = Number(v || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
};
const PER_PAGE = 10;

const STATUS_BADGES = {
  'Pending Approval': { cls: 'tr2-badge--warning', text: 'Pending Approval' },
  'Active OJT': { cls: 'tr2-badge--active', text: 'Active OJT' },
  'Undeployed': { cls: 'tr2-badge--undeployed', text: 'Undeployed' },
  'Emergency Pending': { cls: 'tr2-badge--warning', text: 'Emergency Pending' },
  'On Medical Leave': { cls: 'tr2-badge--leave', text: 'On Medical Leave' },
  'Withdrawn (Emergency)': { cls: 'tr2-badge--withdrawn', text: 'Withdrawn (Emergency)' },
  'Pull-Out Requested': { cls: 'tr2-badge--warning', text: 'Pull-Out Requested' },
  'Pull-Out Recommended': { cls: 'tr2-badge--leave', text: 'Pull-Out Recommended' },
  'Pulled Out (Approved)': { cls: 'tr2-badge--withdrawn', text: 'Pulled Out (Approved)' },
};

const BAR_COLOR = pct => pct >= 75 ? '#005930' : pct >= 40 ? '#10B981' : '#F59E0B';

/* ── Requirements Indicator Helper ──
   Shows distinct badge indicators for all requirement statuses:
   Not Assigned, Not Submitted (flagged if overdue), Revision Needed, Ready for Review, and Verified. ── */
function renderRequirementsIndicator(t) {
  const req = t.requirements;
  const rStatus = t.requirements_status || (req ? req.status : 'not_assigned');

  // Count approved items if items exist
  let approvedFraction = '';
  if (req && Array.isArray(req.items) && req.items.length > 0) {
    const total = req.items.length;
    const approved = req.items.filter(it => it.status === 'approved').length;
    approvedFraction = ` (${approved}/${total})`;
  }

  // 1. Not Assigned (No packet created for this student yet)
  if (!req || rStatus === 'not_assigned') {
    return `
      <div style="margin-top:4px;">
        <span class="badge-req-indicator badge-req-indicator--unassigned" title="No OJT requirements packet assigned yet — click View to assign">
          ${icon('alertCircle', 11)} Reqs: Not Assigned
        </span>
      </div>`;
  }

  // 2. Verified and approved
  if (rStatus === 'verified' || req.status === 'verified' || req.is_verified) {
    return `
      <div style="margin-top:4px;">
        <span class="badge-req-indicator badge-req-indicator--verified" title="All pre-deployment requirements verified and approved">
          ${icon('checkCircle', 11)} Reqs: Verified${approvedFraction}
        </span>
      </div>`;
  }

  // 3. Revision requested by supervisor
  if (rStatus === 'needs_revision' || req.status === 'needs_revision' || req.needs_revision) {
    return `
      <div style="margin-top:4px;">
        <span class="badge-req-indicator badge-req-indicator--revision" title="Revision requested: ${escapeHtml(req.supervisor_remarks || 'Update required documents')}">
          ${icon('alertTriangle', 11)} Reqs: Revision Needed${approvedFraction}
        </span>
      </div>`;
  }

  // 4. Student submitted, waiting for supervisor review/verification
  if (rStatus === 'submitted' || req.status === 'submitted') {
    return `
      <div style="margin-top:4px;">
        <span class="badge-req-indicator badge-req-indicator--submitted" title="Student submitted Google Drive folder — click to review and verify">
          ${icon('folder', 11)} Reqs: Ready for Review${approvedFraction}
        </span>
      </div>`;
  }

  // 5. Assigned but student has not submitted yet
  if (rStatus === 'pending' || req.status === 'pending' || req.is_pending) {
    const isOverdue = t.is_requirements_overdue || (req.due_date && new Date(req.due_date) < new Date());
    return `
      <div style="margin-top:4px;">
        <span class="badge-req-indicator badge-req-indicator--pending" title="Document packet assigned but student has not submitted files yet${isOverdue ? ' (Past Due Date)' : ''}">
          ${icon('clock', 11)} Reqs: Not Submitted${approvedFraction} ${isOverdue ? '<strong style="color:#DC2626;font-size:0.68rem;margin-left:2px;">(Overdue)</strong>' : ''}
        </span>
      </div>`;
  }

  return '';
}

function escapeHtml(str = '') {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initials(name = '') {
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

/* ── Toast Notification Helper (delegates to unified feedback) ── */

/* ── Student Approval Modal ── */
function openStudentApprovalModal({ student, onApproved, apiEndpoint = `/supervisor/trainees/${student.id}/approve` }) {
  const existing = document.querySelector('.modal-backdrop-sp-action');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop modal-backdrop-sp-action';
  backdrop.style.zIndex = '1200';

  const init = initials(student.name);

  backdrop.innerHTML = `
    <div class="modal sp-action-modal">
      <div class="sp-action-modal__header" style="background:linear-gradient(135deg,rgba(0,89,48,0.08),rgba(16,185,129,0.04));">
        <div class="sp-action-modal__header-left">
          <div class="sp-action-modal__icon sp-action-modal__icon--approve">
            ${icon('check', 20)}
          </div>
          <div>
            <h3 class="sp-action-modal__title">Approve Student Registration</h3>
            <p class="sp-action-modal__subtitle">Verify enrollment and grant OJT Portal access</p>
          </div>
        </div>
        <button class="modal__close" id="sp-approve-close" aria-label="Close modal">${icon('x', 16)}</button>
      </div>

      <div class="sp-action-modal__body">
        <!-- Student Info Card -->
        <div class="sp-student-card">
          ${student.avatar_url
            ? `<img src="${storageUrl(student.avatar_url)}" alt="${escapeHtml(student.name)}" class="sp-student-card__avatar" style="object-fit:cover;" />`
            : `<div class="sp-student-card__avatar">${init}</div>`}
          <div class="sp-student-card__info">
            <h4 class="sp-student-card__name">${escapeHtml(student.name)}</h4>
            <div class="sp-student-card__id-row">
              <span class="sp-student-card__id">${escapeHtml(student.studentId || student.student_id || 'No ID')}</span>
              <span class="sp-student-card__course">${escapeHtml(student.course || student.program || 'CHMSU Program')}</span>
            </div>
            <div class="sp-student-card__meta-grid">
              <div class="sp-student-card__meta-item">
                <span>Email:</span>
                <strong title="${escapeHtml(student.email)}">${escapeHtml(student.email || '—')}</strong>
              </div>
              <div class="sp-student-card__meta-item">
                <span>Section:</span>
                <strong>${escapeHtml(student.section || '—')}</strong>
              </div>
              <div class="sp-student-card__meta-item">
                <span>Year:</span>
                <strong>${escapeHtml(student.year || student.year_level || '—')}</strong>
              </div>
              <div class="sp-student-card__meta-item">
                <span>Source:</span>
                <strong style="text-transform:capitalize;color:#D97706;">${escapeHtml(student.registration_source || 'Self-Registered')}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- Verification Highlights -->
        <div class="sp-activation-box">
          <div class="sp-activation-box__item">
            ${icon('checkCircle', 15)}
            <div>
              <strong>Instant Portal Activation:</strong> Student will be immediately unlocked and allowed to log in to their student dashboard and browse verified OJT postings.
            </div>
          </div>
          <div class="sp-activation-box__item">
            ${icon('mail', 15)}
            <div>
              <strong>Welcome Email Dispatch:</strong> An automatic confirmation email will be sent to <strong>${escapeHtml(student.email)}</strong> with their login link.
            </div>
          </div>
        </div>

        <div id="sp-approve-error" style="display:none;background:#FEE2E2;border:1px solid #FCA5A5;color:#991B1B;padding:10px 14px;border-radius:8px;font-size:0.82rem;"></div>
      </div>

      <div class="sp-action-modal__footer">
        <button class="btn btn--outline btn--sm" id="sp-approve-cancel" type="button">Cancel</button>
        <button class="btn btn--primary btn--sm" id="sp-approve-confirm" type="button" style="background:#005930;border-color:#005930;gap:7px;font-weight:600;">
          ${icon('check', 15)} Confirm &amp; Approve Student
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.querySelector('#sp-approve-close').addEventListener('click', close);
  backdrop.querySelector('#sp-approve-cancel').addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const confirmBtn = backdrop.querySelector('#sp-approve-confirm');
  const errBox = backdrop.querySelector('#sp-approve-error');

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = `<span class="spinner-sm"></span> Approving…`;
    errBox.style.display = 'none';

    try {
      const res = await apiPost(apiEndpoint, {});
      close();
      if (typeof onApproved === 'function') onApproved(res);
    } catch (err) {
      errBox.textContent = err?.message || 'Failed to approve student. Please try again.';
      errBox.style.display = 'block';
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `${icon('check', 15)} Confirm &amp; Approve Student`;
    }
  });
}

/* ── Student Rejection Modal ── */
function openStudentRejectionModal({ student, onRejected, apiEndpoint = `/supervisor/trainees/${student.id}/reject` }) {
  const existing = document.querySelector('.modal-backdrop-sp-action');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop modal-backdrop-sp-action';
  backdrop.style.zIndex = '1200';

  const REASON_PRESETS = [
    'Student ID not found in official CHMSU enrollment records.',
    'Incorrect course program or section selected.',
    'Duplicate account registered for this student.',
    'Incomplete or invalid registration credentials.',
  ];

  backdrop.innerHTML = `
    <div class="modal sp-action-modal">
      <div class="sp-action-modal__header" style="background:linear-gradient(135deg,rgba(220,38,38,0.08),rgba(244,63,94,0.04));">
        <div class="sp-action-modal__header-left">
          <div class="sp-action-modal__icon sp-action-modal__icon--reject">
            ${icon('x', 20)}
          </div>
          <div>
            <h3 class="sp-action-modal__title">Reject Student Registration</h3>
            <p class="sp-action-modal__subtitle">Decline enrollment and provide feedback to the applicant</p>
          </div>
        </div>
        <button class="modal__close" id="sp-reject-close" aria-label="Close modal">${icon('x', 16)}</button>
      </div>

      <div class="sp-action-modal__body">
        <!-- Target Student Pill -->
        <div style="background:var(--bg-surface,#f8fafc);border:1px solid var(--border-default,#e2e8f0);border-radius:12px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="min-width:0;">
            <strong style="display:block;font-size:0.92rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(student.name)}</strong>
            <span style="font-size:0.8rem;color:var(--text-tertiary);">${escapeHtml(student.studentId || student.student_id || 'No ID')} &bull; ${escapeHtml(student.course || student.program || 'CHMSU Program')}</span>
          </div>
          <span class="badge badge--warning" style="font-size:0.75rem;padding:3px 8px;flex-shrink:0;">Pending Review</span>
        </div>

        <!-- Reason Selection & Textarea -->
        <div class="sp-reason-section">
          <div class="sp-reason-label">
            <span style="font-weight:600;font-size:0.88rem;">Reason for Rejection <span style="color:#EF4444;">*</span></span>
            <span style="font-size:0.75rem;color:var(--text-tertiary);">Visible to student on login</span>
          </div>

          <div class="sp-reason-chips">
            ${REASON_PRESETS.map((p, idx) => `
              <button type="button" class="sp-reason-chip ${idx === 0 ? 'is-active' : ''}" data-reason="${escapeHtml(p)}">${escapeHtml(p)}</button>
            `).join('')}
          </div>

          <textarea class="sp-reason-textarea" id="sp-rejection-reason" placeholder="Enter reason for declining this student registration..." style="font-size:0.88rem;">${escapeHtml(REASON_PRESETS[0])}</textarea>
        </div>

        <div class="sp-warning-box">
          ${icon('alertTriangle', 16)}
          <div style="font-size:0.82rem;">
            <strong>Student Access Restricted:</strong> This student will not be permitted to access the system and will see this reason when attempting to sign in.
          </div>
        </div>

        <div id="sp-reject-error" style="display:none;background:#FEE2E2;border:1px solid #FCA5A5;color:#991B1B;padding:10px 14px;border-radius:8px;font-size:0.82rem;"></div>
      </div>

      <div class="sp-action-modal__footer">
        <button class="btn btn--outline btn--sm" id="sp-reject-cancel" type="button">Cancel</button>
        <button class="btn btn--sm" id="sp-reject-confirm" type="button" style="background:#DC2626;color:#ffffff;border:1px solid #DC2626;gap:6px;font-weight:600;">
          ${icon('x', 14)} Confirm Rejection
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.querySelector('#sp-reject-close').addEventListener('click', close);
  backdrop.querySelector('#sp-reject-cancel').addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const textarea = backdrop.querySelector('#sp-rejection-reason');
  const chips = backdrop.querySelectorAll('.sp-reason-chip');

  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      textarea.value = chip.dataset.reason;
      textarea.focus();
    });
  });

  textarea.addEventListener('input', () => {
    chips.forEach(c => {
      if (c.dataset.reason === textarea.value.trim()) {
        c.classList.add('is-active');
      } else {
        c.classList.remove('is-active');
      }
    });
  });

  const confirmBtn = backdrop.querySelector('#sp-reject-confirm');
  const errBox = backdrop.querySelector('#sp-reject-error');

  confirmBtn.addEventListener('click', async () => {
    const reason = textarea.value.trim();
    if (!reason) {
      errBox.textContent = 'Please specify a rejection reason before confirming.';
      errBox.style.display = 'block';
      textarea.focus();
      return;
    }

    confirmBtn.disabled = true;
    confirmBtn.innerHTML = `<span class="spinner-sm"></span> Rejecting…`;
    errBox.style.display = 'none';

    try {
      const res = await apiPost(apiEndpoint, { reason });
      close();
      if (typeof onRejected === 'function') onRejected(res);
    } catch (err) {
      errBox.textContent = err?.message || 'Failed to reject student registration.';
      errBox.style.display = 'block';
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `${icon('x', 14)} Confirm Rejection`;
    }
  });
}

export default function traineesPage(container) {
  const user = getState('user') || {};
  const programName = user.course || 'OJT';

  container.innerHTML = `
    <!-- ═══ Page Header ═══ -->
    <div class="tr2-page-head anim-fade-in-up">
      <div class="tr2-page-head__left">
        <div class="tr2-page-head__badge-row">
          <span class="tr2-program-pill">${escapeHtml(programName)} Program Coordinator</span>
          <span class="tr2-cohort-pill" id="tr2-cohort-count">Loading trainees…</span>
        </div>
        <h1 class="tr2-page-head__title">
          <span>My Trainees</span>
        </h1>
        <p class="tr2-page-head__sub">Monitor student deployment, verify host company assignments, and track real-time OJT training hours.</p>
      </div>
      <div class="tr2-page-head__actions">
        <button class="tr2-refresh-btn" id="trainee-refresh-btn" title="Refresh Trainee List">
          ${icon('refreshCw', 15)} <span>Refresh Data</span>
        </button>
        <button class="btn btn--outline btn--sm" onclick="location.hash='/map'">
          ${icon('map', 15)} <span>Trainee Map</span>
        </button>
        <button class="btn btn--outline btn--sm tr2-btn-sky" id="batch-add-hours-btn" title="Batch credit supervisor hours (seminars, events, orientations) to active trainees">
          ${icon('award', 15)} <span>Batch Add Hours</span>
        </button>
        <button class="btn btn--outline btn--sm tr2-btn-emerald" id="batch-assign-packet-btn" title="Batch assign OJT requirements packet to multiple or all students in one click">
          ${icon('clipboardCheck', 15)} <span>Batch Packet</span>
        </button>
        <button class="btn btn--primary btn--sm" id="batch-register-btn">
          ${icon('upload', 15)} <span>Batch Register</span>
        </button>
      </div>
    </div>

    <!-- ═══ Interactive KPI Metric Strip ═══ -->
    <div class="tr2-kpi-row anim-stagger" id="tr2-kpis">
      ${[1, 2, 3, 4].map(() => '<div class="skeleton skeleton--card" style="height:96px;border-radius:16px;"></div>').join('')}
    </div>

    <!-- ═══ Filter & Search Control Card ═══ -->
    <div class="tr2-control-card anim-fade-in-up">
      <!-- Status Tabs -->
      <div class="tr2-status-tabs" id="tr2-status-tabs">
        <button class="tr2-tab-btn is-active" data-status="">
          All Trainees <span class="tr2-tab-count" id="count-all">0</span>
        </button>
        <button class="tr2-tab-btn" data-status="Active OJT">
          Active OJT <span class="tr2-tab-count" id="count-active">0</span>
        </button>
        <button class="tr2-tab-btn" data-status="Pending Approval">
          Pending Approval <span class="tr2-tab-count tr2-tab-count--amber" id="count-pending">0</span>
        </button>
        <button class="tr2-tab-btn" data-status="Undeployed">
          Undeployed <span class="tr2-tab-count" id="count-undeployed">0</span>
        </button>
        <button class="tr2-tab-btn" data-status="Missing Requirements" title="Students who haven't completed, submitted, or been assigned OJT requirements">
          ${icon('alertCircle', 14)} Missing Reqs <span class="tr2-tab-count tr2-tab-count--rose" id="count-missing-reqs">0</span>
        </button>
        <button class="tr2-tab-btn" data-status="Emergency">
          Leave &amp; Notice <span class="tr2-tab-count" id="count-emergency">0</span>
        </button>
      </div>

      <!-- Filter & Search Toolbar -->
      <div class="tr2-filter-toolbar">
        <div class="tr2-search-wrap">
          ${icon('search', 16)}
          <input class="tr2-search-input" id="trainee-search" placeholder="Search by student name, email, company, section, or student ID…" autocomplete="off" />
          <button class="tr2-search-clear" id="trainee-search-clear" aria-label="Clear search" style="display:none;" type="button">
            ${icon('x', 14)}
          </button>
        </div>

        <div class="tr2-filter-tools">
          <div class="tr2-select-wrap">
            ${icon('clipboardCheck', 14)}
            <select class="tr2-select" id="trainee-requirements-filter" title="Filter by Requirements Compliance">
              <option value="">All Requirements</option>
              <option value="missing">⚠️ Missing / Incomplete Reqs</option>
              <option value="not_assigned">📋 Not Assigned (No Packet)</option>
              <option value="not_submitted">⏳ Assigned (Not Submitted)</option>
              <option value="needs_revision">🔄 Revision Needed</option>
              <option value="submitted">📥 Ready for Review</option>
              <option value="verified">✅ Verified &amp; Met</option>
            </select>
          </div>

          <div class="tr2-select-wrap">
            ${icon('calendar', 14)}
            <select class="tr2-select" id="trainee-schedule-filter" title="Filter by Host Company OJT Schedule">
              <option value="">All Schedules</option>
              <option value="missing">⏳ Missing / Pending Schedule</option>
              <option value="not_set">📋 Not Requested Yet</option>
              <option value="requested">🔔 Requested (Awaiting Company)</option>
              <option value="confirmed">✅ Schedule Confirmed</option>
            </select>
          </div>

          <div class="tr2-select-wrap">
            ${icon('filter', 14)}
            <select class="tr2-select" id="trainee-section-filter" title="Filter by Section">
              <option value="">All Sections</option>
            </select>
          </div>

          <div class="tr2-select-wrap">
            ${icon('barChart2', 14)}
            <select class="tr2-select" id="trainee-sort-filter" title="Sort Trainees">
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="name_desc">Sort: Name (Z–A)</option>
              <option value="progress_desc">Sort: Progress (High to Low)</option>
              <option value="progress_asc">Sort: Progress (Low to High)</option>
              <option value="hours_desc">Sort: Hours Rendered</option>
            </select>
          </div>

          <button class="btn btn--ghost btn--sm" id="trainee-reset-filters" style="display:none;padding:9px 12px;font-size:0.82rem;gap:5px;" title="Reset all filters" type="button">
            ${icon('x', 14)} Reset
          </button>
        </div>
      </div>
    </div>

    <!-- ═══ Floating Batch Action Bar ═══ -->
    <div class="tr2-floating-batch-bar" id="tr2-batch-bar" style="display:none;">
      <div class="tr2-floating-batch-bar__left">
        ${icon('checkCircle', 18)}
        <span><strong id="tr2-batch-selected-count">0</strong> trainee(s) selected</span>
        <button type="button" class="btn btn--ghost btn--xs" id="tr2-batch-select-filtered" style="color:#ffffff;text-decoration:underline;padding:2px 6px;font-size:0.75rem;cursor:pointer;">
          Select all <span id="tr2-batch-filtered-count">0</span> filtered
        </button>
      </div>
      <div class="tr2-floating-batch-bar__right">
        <button type="button" class="btn btn--ghost btn--sm" id="tr2-batch-clear-btn" style="color:#ffffff;border-color:rgba(255,255,255,0.35);font-size:0.78rem;">
          Clear Selection
        </button>
        <button type="button" class="btn btn--outline btn--sm" id="tr2-batch-add-hours-btn" style="background:rgba(255,255,255,0.14);color:#ffffff;border-color:rgba(255,255,255,0.45);font-weight:700;font-size:0.82rem;gap:6px;" title="Credit supervisor hours (events/seminars) to selected active trainees">
          ${icon('award', 15)} Add Hours
        </button>
        <button type="button" class="btn btn--outline btn--sm" id="tr2-batch-req-sched-btn" style="background:rgba(255,255,255,0.14);color:#ffffff;border-color:rgba(255,255,255,0.45);font-weight:700;font-size:0.82rem;gap:6px;" title="Ask host companies for selected students' OJT work schedules">
          ${icon('calendar', 15)} Request Schedule
        </button>
        <button type="button" class="btn btn--primary btn--sm" id="tr2-batch-trigger-btn" style="background:#ffffff;color:#005930;border-color:#ffffff;font-weight:700;font-size:0.82rem;gap:6px;">
          ${icon('clipboardCheck', 15)} Assign Requirement Packet
        </button>
      </div>
    </div>

    <!-- ═══ Redesigned Table Card (8 Neat Columns, Multi-Select Enabled) ═══ -->
    <div class="tr2-table-card anim-fade-in-up">
      <div class="tr2-table-wrap">
        <table class="tr2-table" id="trainee-table">
          <thead>
            <tr>
              <th style="width:44px;text-align:center;padding:14px 8px;">
                <input type="checkbox" id="tr2-select-all" title="Select all on this page" style="cursor:pointer;accent-color:#005930;width:16px;height:16px;vertical-align:middle;" />
              </th>
              <th style="min-width:260px;">Student Trainee</th>
              <th style="width:125px;">Year Level</th>
              <th style="width:115px;">Section</th>
              <th style="min-width:200px;">Host Company</th>
              <th style="min-width:200px;">OJT Progress</th>
              <th style="width:155px;">Status</th>
              <th style="min-width:240px;width:250px;text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody id="trainee-tbody"></tbody>
        </table>
      </div>

      <!-- ═══ Pagination Footer ═══ -->
      <div class="tr2-table-footer" id="trainee-pagination-wrap" style="display:none;">
        <div class="tr2-table-footer__info" id="trainee-page-info"></div>
        <div class="tr2-pagination" id="trainee-page-controls"></div>
      </div>
    </div>

    <!-- ═══ Modal Root ═══ -->
    <div id="trainee-modal-root"></div>
  `;

  let allTrainees = [];
  let filteredTrainees = [];
  let currentPage = 1;
  let activeStatusTab = '';
  let activeKpiKey = 'all';
  const selectedIds = new Set();

  loadTrainees();

  async function loadTrainees(isManualRefresh = false) {
    const tbody = container.querySelector('#trainee-tbody');
    const refreshBtn = container.querySelector('#trainee-refresh-btn');

    if (isManualRefresh && refreshBtn) {
      refreshBtn.classList.add('is-spinning');
      refreshBtn.disabled = true;
    }

    if (!isManualRefresh) {
      showSkeleton(tbody, 6);
    }

    try {
      const res = await apiGet('/supervisor/trainees', { forceRefresh: true });
      if (!res || !res.success) throw new Error('Failed to load trainees');
      allTrainees = Array.isArray(res.data) ? res.data : [];

      // Update cohort badge
      const cohortBadge = container.querySelector('#tr2-cohort-count');
      if (cohortBadge) {
        cohortBadge.textContent = `${allTrainees.length} Enrolled Students`;
      }

      if (Array.isArray(res.sections)) {
        populateSectionFilter(res.sections);
      }

      renderKpis(allTrainees);
      updateTabCounts(allTrainees);
      applyFilters();

      // Prune any deleted or un-enrolled IDs from selection
      const validIds = new Set(allTrainees.map(t => t.id));
      for (const id of selectedIds) {
        if (!validIds.has(id)) selectedIds.delete(id);
      }
      updateBatchBar();

      handleDeepLink();

      if (isManualRefresh) {
        showToast('Trainee records updated successfully!', 'success');
      }
    } catch (err) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="tr2-empty">
              <div class="tr2-empty__icon" style="background:#FEE2E2;color:#DC2626;">${icon('alertTriangle', 30)}</div>
              <h3 style="margin:4px 0 2px;font-size:1.15rem;font-weight:700;color:var(--text-primary);">Could not load trainees</h3>
              <p class="text-tertiary" style="margin:0 0 14px;font-size:0.9rem;">${escapeHtml(err.message)}</p>
              <button class="btn btn--outline btn--sm" id="tr2-retry-btn" style="font-weight:600;">Try Again</button>
            </div>
          </td>
        </tr>`;
      const retryBtn = tbody.querySelector('#tr2-retry-btn');
      if (retryBtn) retryBtn.addEventListener('click', () => loadTrainees(true));
    } finally {
      if (refreshBtn) {
        refreshBtn.classList.remove('is-spinning');
        refreshBtn.disabled = false;
      }
    }
  }

  function handleDeepLink() {
    const raw = window.location.hash.slice(1);
    if (!raw.includes('?')) return;
    const search = raw.slice(raw.indexOf('?') + 1);
    const params = new URLSearchParams(search);
    const targetStudentId = parseInt(params.get('student_id'), 10);
    const action = params.get('action');

    if (targetStudentId && action === 'review_emergency') {
      const target = allTrainees.find(x => x.id === targetStudentId);
      if (target && target.emergency_request) {
        openReviewEmergencyModal({
          trainee: target,
          onReviewed: () => loadTrainees(),
        });
        window.history.replaceState(null, '', '#/trainees');
      }
    }
  }

  /* ── Skeleton loader (7 Columns) ── */
  function showSkeleton(tbody, count = 6) {
    tbody.innerHTML = Array.from({ length: count }, () => `
      <tr style="opacity:0.45;">
        <td>
          <div class="tr2-trainee-cell">
            <div style="width:44px;height:44px;border-radius:50%;background:var(--bg-tertiary);flex-shrink:0;"></div>
            <div style="flex:1;">
              <div style="height:14px;width:140px;background:var(--bg-tertiary);border-radius:4px;margin-bottom:6px;"></div>
              <div style="height:11px;width:190px;background:var(--bg-tertiary);border-radius:4px;"></div>
            </div>
          </div>
        </td>
        <td><div style="height:13px;width:75px;background:var(--bg-tertiary);border-radius:4px;"></div></td>
        <td><div style="height:24px;width:70px;background:var(--bg-tertiary);border-radius:6px;"></div></td>
        <td><div style="height:14px;width:140px;background:var(--bg-tertiary);border-radius:4px;"></div></td>
        <td><div style="height:14px;width:120px;background:var(--bg-tertiary);border-radius:4px;"></div></td>
        <td><div style="height:26px;width:95px;background:var(--bg-tertiary);border-radius:999px;"></div></td>
        <td style="text-align:right;"><div style="height:32px;width:80px;background:var(--bg-tertiary);border-radius:8px;display:inline-block;"></div></td>
      </tr>`).join('');
  }

  /* ── Interactive KPI Summary Metrics ── */
  function renderKpis(list) {
    const total      = list.length;
    const activeOjt  = list.filter(t => t.status === 'Active OJT').length;
    const placed     = list.filter(t => t.hasPlacement).length;
    const pending    = list.filter(t => t.approval_status === 'pending' || t.emergency_status !== 'none' || t.pull_out_status === 'pending_supervisor').length;

    const kpiData = [
      { key: 'all',     label: 'Total Trainees',    val: total,     sub: 'Enrolled cohort',       ic: 'users',       bg: 'rgba(0, 89, 48, 0.08)', color: '#005930' },
      { key: 'active',  label: 'Active OJT',        val: activeOjt, sub: 'Rendering hours',        ic: 'checkCircle', bg: 'rgba(16, 185, 129, 0.12)', color: '#059669' },
      { key: 'placed',  label: 'Company Placed',    val: placed,    sub: 'Host assignments',       ic: 'briefcase',   bg: 'rgba(37, 99, 235, 0.12)', color: '#2563EB' },
      { key: 'pending', label: 'Action Needed',     val: pending,   sub: 'Approvals & leaves',    ic: 'clock',       bg: 'rgba(245, 158, 11, 0.12)', color: '#D97706' },
    ];

    const kpiRow = container.querySelector('#tr2-kpis');
    kpiRow.innerHTML = kpiData.map(k => `
      <div class="tr2-kpi ${activeKpiKey === k.key ? 'is-selected' : ''}" data-kpi="${k.key}">
        <div class="tr2-kpi__icon" style="background:${k.bg};color:${k.color};">
          ${icon(k.ic, 24)}
        </div>
        <div class="tr2-kpi__content">
          <div class="tr2-kpi__val">${k.val}</div>
          <div class="tr2-kpi__lbl">${k.label}</div>
          <div class="tr2-kpi__sub">${k.sub}</div>
        </div>
      </div>`).join('');

    // Wire up click-to-filter on KPI cards
    kpiRow.querySelectorAll('.tr2-kpi').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.kpi;
        activeKpiKey = key;
        kpiRow.querySelectorAll('.tr2-kpi').forEach(c => c.classList.remove('is-selected'));
        card.classList.add('is-selected');

        // Sync with status tabs
        if (key === 'all') {
          activeStatusTab = '';
        } else if (key === 'active') {
          activeStatusTab = 'Active OJT';
        } else if (key === 'pending') {
          activeStatusTab = 'Pending Approval';
        } else if (key === 'placed') {
          activeStatusTab = 'Placed';
        }

        syncStatusTabUi();
        currentPage = 1;
        applyFilters();
      });
    });
  }

  function updateTabCounts(list) {
    const total       = list.length;
    const active      = list.filter(t => t.status === 'Active OJT').length;
    const pending     = list.filter(t => t.approval_status === 'pending').length;
    const undeployed  = list.filter(t => t.status === 'Undeployed').length;
    const emergency   = list.filter(t => t.emergency_status !== 'none' || t.status.includes('Leave') || t.status.includes('Emergency')).length;
    const missingReqs = list.filter(t => !t.requirements || t.requirements.status === 'pending' || t.requirements.status === 'needs_revision' || t.is_missing_requirements).length;

    const setEl = (id, val) => {
      const el = container.querySelector(id);
      if (el) el.textContent = val;
    };

    setEl('#count-all', total);
    setEl('#count-active', active);
    setEl('#count-pending', pending);
    setEl('#count-undeployed', undeployed);
    setEl('#count-emergency', emergency);
    setEl('#count-missing-reqs', missingReqs);
  }

  function syncStatusTabUi() {
    container.querySelectorAll('.tr2-tab-btn').forEach(btn => {
      const btnStatus = btn.dataset.status;
      if (btnStatus === activeStatusTab) {
        btn.classList.add('is-active');
      } else {
        btn.classList.remove('is-active');
      }
    });
  }

  /* ── Populate dynamic sections ── */
  function populateSectionFilter(sections) {
    const sel = container.querySelector('#trainee-section-filter');
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="">All Sections</option>' +
      sections.map(s => `<option value="${escapeHtml(s)}"${s === current ? ' selected' : ''}>Section ${escapeHtml(s)}</option>`).join('');
  }

  /* ── Event listeners for filtering ── */
  const searchInput    = container.querySelector('#trainee-search');
  const searchClear    = container.querySelector('#trainee-search-clear');
  const reqSelect      = container.querySelector('#trainee-requirements-filter');
  const schedSelect    = container.querySelector('#trainee-schedule-filter');
  const sectionSelect  = container.querySelector('#trainee-section-filter');
  const sortSelect     = container.querySelector('#trainee-sort-filter');
  const resetBtn       = container.querySelector('#trainee-reset-filters');
  const statusTabsWrap = container.querySelector('#tr2-status-tabs');
  const refreshBtn     = container.querySelector('#trainee-refresh-btn');

  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => loadTrainees(true));
  }

  // Status Tab Clicks
  if (statusTabsWrap) {
    statusTabsWrap.querySelectorAll('.tr2-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        statusTabsWrap.querySelectorAll('.tr2-tab-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        activeStatusTab = btn.dataset.status || '';

        // Update active KPI key sync
        if (activeStatusTab === '') activeKpiKey = 'all';
        else if (activeStatusTab === 'Active OJT') activeKpiKey = 'active';
        else if (activeStatusTab === 'Pending Approval') activeKpiKey = 'pending';
        else activeKpiKey = '';

        container.querySelectorAll('#tr2-kpis .tr2-kpi').forEach(c => {
          c.classList.toggle('is-selected', c.dataset.kpi === activeKpiKey);
        });

        currentPage = 1;
        applyFilters();
      });
    });
  }

  let debounceTimer = null;
  searchInput.addEventListener('input', () => {
    const hasVal = Boolean(searchInput.value.trim());
    searchClear.style.display = hasVal ? 'flex' : 'none';

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      currentPage = 1;
      applyFilters();
    }, 200);
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.style.display = 'none';
    currentPage = 1;
    applyFilters();
    searchInput.focus();
  });

  if (reqSelect) {
    reqSelect.addEventListener('change', () => {
      currentPage = 1;
      applyFilters();
    });
  }

  if (schedSelect) {
    schedSelect.addEventListener('change', () => {
      currentPage = 1;
      applyFilters();
    });
  }

  sectionSelect.addEventListener('change', () => {
    currentPage = 1;
    applyFilters();
  });

  sortSelect.addEventListener('change', () => {
    currentPage = 1;
    applyFilters();
  });

  resetBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.style.display = 'none';
    if (reqSelect) reqSelect.value = '';
    if (schedSelect) schedSelect.value = '';
    sectionSelect.value = '';
    sortSelect.value = 'name_asc';
    activeStatusTab = '';
    activeKpiKey = 'all';
    syncStatusTabUi();
    container.querySelectorAll('#tr2-kpis .tr2-kpi').forEach(c => {
      c.classList.toggle('is-selected', c.dataset.kpi === 'all');
    });
    currentPage = 1;
    applyFilters();
  });

  const batchRegisterBtn = container.querySelector('#batch-register-btn');
  if (batchRegisterBtn) {
    batchRegisterBtn.addEventListener('click', () => {
      openStudentImportModal(() => {
        loadTrainees();
      });
    });
  }

  /* ── Batch Trainee Selection & Requirements Packet Dispatch ── */
  function updateBatchBar() {
    const bar = container.querySelector('#tr2-batch-bar');
    const countEl = container.querySelector('#tr2-batch-selected-count');
    const filteredCountEl = container.querySelector('#tr2-batch-filtered-count');
    const masterCheckbox = container.querySelector('#tr2-select-all');

    if (!bar) return;

    const count = selectedIds.size;
    if (countEl) countEl.textContent = count;
    if (filteredCountEl) filteredCountEl.textContent = filteredTrainees.length;

    // Calculate visible page items
    const totalItems = filteredTrainees.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * PER_PAGE;
    const endIndex = Math.min(totalItems, startIndex + PER_PAGE);
    const pageData = filteredTrainees.slice(startIndex, endIndex);

    if (masterCheckbox) {
      const allPageSelected = pageData.length > 0 && pageData.every(t => selectedIds.has(t.id));
      const somePageSelected = pageData.some(t => selectedIds.has(t.id));
      masterCheckbox.checked = allPageSelected;
      masterCheckbox.indeterminate = !allPageSelected && somePageSelected;
    }

    bar.style.display = count > 0 ? 'flex' : 'none';
  }

  function triggerBatchRequirementsModal(scopeOverride = null) {
    const selectedList = allTrainees.filter(t => selectedIds.has(t.id));
    const sectionVal = sectionSelect ? sectionSelect.value : '';

    openAssignRequirementsModal({
      isBatch: true,
      selectedStudents: selectedList,
      filteredStudents: filteredTrainees,
      allStudents: allTrainees,
      initialScope: scopeOverride || (selectedList.length > 0 ? 'selected' : (filteredTrainees.length > 0 && filteredTrainees.length < allTrainees.length ? 'filtered' : 'all')),
      sectionFilterName: sectionVal,
      onAssigned: (res) => {
        selectedIds.clear();
        updateBatchBar();
        showToast(res?.message || 'Requirement packets successfully dispatched to students!', 'success');
        loadTrainees();
      }
    });
  }

  // Header Batch Add Supervisor Hours button
  const batchAddHoursBtn = container.querySelector('#batch-add-hours-btn');
  if (batchAddHoursBtn) {
    batchAddHoursBtn.addEventListener('click', () => {
      const selectedList = allTrainees.filter(t => selectedIds.has(t.id));
      openSupervisorHoursModal({
        mode: 'batch',
        allTrainees,
        selectedStudents: selectedList,
        onSaved: (res) => {
          selectedIds.clear();
          updateBatchBar();
          showToast(res?.message || 'Supervisor hours credited successfully!', 'success');
          loadTrainees();
        }
      });
    });
  }

  // Header Batch Packet button
  const batchAssignPacketBtn = container.querySelector('#batch-assign-packet-btn');
  if (batchAssignPacketBtn) {
    batchAssignPacketBtn.addEventListener('click', () => {
      triggerBatchRequirementsModal();
    });
  }

  // Floating bar Add Supervisor Hours button
  const batchAddHoursBarBtn = container.querySelector('#tr2-batch-add-hours-btn');
  if (batchAddHoursBarBtn) {
    batchAddHoursBarBtn.addEventListener('click', () => {
      const selectedList = allTrainees.filter(t => selectedIds.has(t.id));
      openSupervisorHoursModal({
        mode: 'batch',
        allTrainees,
        selectedStudents: selectedList,
        onSaved: (res) => {
          selectedIds.clear();
          updateBatchBar();
          showToast(res?.message || 'Supervisor hours credited successfully!', 'success');
          loadTrainees();
        }
      });
    });
  }

  // Floating bar Trigger Assign button
  const batchTriggerBtn = container.querySelector('#tr2-batch-trigger-btn');
  if (batchTriggerBtn) {
    batchTriggerBtn.addEventListener('click', () => {
      triggerBatchRequirementsModal('selected');
    });
  }

  // Floating bar Request Schedule button
  const batchReqSchedBtn = container.querySelector('#tr2-batch-req-sched-btn');
  if (batchReqSchedBtn) {
    batchReqSchedBtn.addEventListener('click', () => {
      const selectedList = allTrainees.filter(t => selectedIds.has(t.id));
      openScheduleRequestModal({
        students: selectedList,
        onRequested: (res) => {
          selectedIds.clear();
          updateBatchBar();
          showToast(res?.message || 'OJT schedule request sent to host company!', 'success');
          loadTrainees();
        }
      });
    });
  }

  // Floating bar Clear Selection button
  const batchClearBtn = container.querySelector('#tr2-batch-clear-btn');
  if (batchClearBtn) {
    batchClearBtn.addEventListener('click', () => {
      selectedIds.clear();
      updateBatchBar();
      renderTable();
    });
  }

  // Floating bar Select All Filtered button
  const batchSelectFilteredBtn = container.querySelector('#tr2-batch-select-filtered');
  if (batchSelectFilteredBtn) {
    batchSelectFilteredBtn.addEventListener('click', () => {
      filteredTrainees.forEach(t => selectedIds.add(t.id));
      updateBatchBar();
      renderTable();
    });
  }

  // Master checkbox in table header
  const masterCheckbox = container.querySelector('#tr2-select-all');
  if (masterCheckbox) {
    masterCheckbox.addEventListener('change', () => {
      const totalItems = filteredTrainees.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE));
      const safePage = Math.min(currentPage, totalPages);
      const startIndex = (safePage - 1) * PER_PAGE;
      const endIndex = Math.min(totalItems, startIndex + PER_PAGE);
      const pageData = filteredTrainees.slice(startIndex, endIndex);

      if (masterCheckbox.checked) {
        pageData.forEach(t => selectedIds.add(t.id));
      } else {
        pageData.forEach(t => selectedIds.delete(t.id));
      }
      updateBatchBar();
      renderTable();
    });
  }

  function applyFilters() {
    const q        = searchInput.value.toLowerCase().trim();
    const section  = sectionSelect.value;
    const reqVal   = reqSelect ? reqSelect.value : '';
    const schedVal = schedSelect ? schedSelect.value : '';
    const sortVal  = sortSelect.value;

    const hasActiveFilters = Boolean(q || activeStatusTab || section || reqVal || schedVal || sortVal !== 'name_asc');
    resetBtn.style.display = hasActiveFilters ? 'inline-flex' : 'none';

    filteredTrainees = allTrainees.filter(t => {
      // Search matching: name, email, company, section, studentId
      if (q) {
        const nameMatch    = t.name && t.name.toLowerCase().includes(q);
        const emailMatch   = t.email && t.email.toLowerCase().includes(q);
        const compMatch    = t.company && t.company.toLowerCase().includes(q);
        const idMatch      = t.studentId && String(t.studentId).toLowerCase().includes(q);
        const sectionMatch = t.section && String(t.section).toLowerCase().includes(q);

        if (!nameMatch && !emailMatch && !compMatch && !idMatch && !sectionMatch) {
          return false;
        }
      }

      // Status matching (Status Tabs)
      if (activeStatusTab) {
        if (activeStatusTab === 'Pending Approval') {
          if (t.approval_status !== 'pending' && t.status !== 'Pending Approval') return false;
        } else if (activeStatusTab === 'Emergency') {
          if (t.emergency_status === 'none' && !t.status.includes('Leave') && !t.status.includes('Emergency')) return false;
        } else if (activeStatusTab === 'Placed') {
          if (!t.hasPlacement) return false;
        } else if (activeStatusTab === 'Missing Requirements') {
          const isMissing = !t.requirements || t.requirements.status === 'pending' || t.requirements.status === 'needs_revision' || t.is_missing_requirements;
          if (!isMissing) return false;
        } else {
          if (t.status !== activeStatusTab) return false;
        }
      }

      // Section matching
      if (section && t.section !== section) return false;

      // Requirements filter matching (Dropdown)
      if (reqVal) {
        const rStatus = t.requirements_status || (t.requirements ? t.requirements.status : 'not_assigned');
        if (reqVal === 'missing') {
          const isMissing = !t.requirements || rStatus === 'not_assigned' || rStatus === 'pending' || rStatus === 'needs_revision' || t.is_missing_requirements;
          if (!isMissing) return false;
        } else if (reqVal === 'not_assigned') {
          if (t.requirements && rStatus !== 'not_assigned') return false;
        } else if (reqVal === 'not_submitted') {
          if (!t.requirements || (rStatus !== 'pending' && !t.requirements.is_pending)) return false;
        } else if (reqVal === 'needs_revision') {
          if (!t.requirements || (rStatus !== 'needs_revision' && !t.requirements.needs_revision)) return false;
        } else if (reqVal === 'submitted') {
          if (!t.requirements || rStatus !== 'submitted') return false;
        } else if (reqVal === 'verified') {
          if (!t.requirements || (rStatus !== 'verified' && !t.requirements.is_verified)) return false;
        }
      }

      // Schedule status filter matching (Dropdown)
      if (schedVal) {
        const sStatus = t.schedule_status || (t.hasPlacement ? (t.has_confirmed_schedule ? 'confirmed' : 'not_set') : 'undeployed');
        if (schedVal === 'missing') {
          if (!['not_set', 'requested'].includes(sStatus)) return false;
        } else if (sStatus !== schedVal) {
          return false;
        }
      }

      return true;
    });

    // Sorting
    filteredTrainees.sort((a, b) => {
      if (sortVal === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '');
      } else if (sortVal === 'name_desc') {
        return (b.name || '').localeCompare(a.name || '');
      } else if (sortVal === 'progress_desc') {
        const pctA = (a.requiredHours > 0 && a.completedHours > 0) ? (a.completedHours / a.requiredHours) : 0;
        const pctB = (b.requiredHours > 0 && b.completedHours > 0) ? (b.completedHours / b.requiredHours) : 0;
        return pctB - pctA;
      } else if (sortVal === 'progress_asc') {
        const pctA = (a.requiredHours > 0 && a.completedHours > 0) ? (a.completedHours / a.requiredHours) : 0;
        const pctB = (b.requiredHours > 0 && b.completedHours > 0) ? (b.completedHours / b.requiredHours) : 0;
        return pctA - pctB;
      } else if (sortVal === 'hours_desc') {
        return (b.completedHours || 0) - (a.completedHours || 0);
      }
      return 0;
    });

    renderTable();
  }

  /* ── Render table with pagination (7 Clean Columns) ── */
  function renderTable() {
    const tbody          = container.querySelector('#trainee-tbody');
    const paginationWrap = container.querySelector('#trainee-pagination-wrap');
    const pageInfo       = container.querySelector('#trainee-page-info');
    const pageControls   = container.querySelector('#trainee-page-controls');

    const totalItems = filteredTrainees.length;

    // Empty state (8 Columns)
    if (!totalItems) {
      paginationWrap.style.display = 'none';
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="tr2-empty">
              <div class="tr2-empty__icon">${icon('users', 34)}</div>
              <h3 style="margin:4px 0 2px;font-size:1.15rem;font-weight:700;color:var(--text-primary);">No trainees found</h3>
              <p class="text-tertiary" style="margin:0 0 14px;font-size:0.9rem;">No students matched your active filters or search query.</p>
              <button class="btn btn--outline btn--sm" id="empty-reset-btn" style="font-size:0.85rem;font-weight:600;">Clear all filters</button>
            </div>
          </td>
        </tr>`;
      const emptyReset = tbody.querySelector('#empty-reset-btn');
      if (emptyReset) {
        emptyReset.addEventListener('click', () => {
          searchInput.value = '';
          searchClear.style.display = 'none';
          if (reqSelect) reqSelect.value = '';
          if (schedSelect) schedSelect.value = '';
          sectionSelect.value = '';
          sortSelect.value = 'name_asc';
          activeStatusTab = '';
          activeKpiKey = 'all';
          syncStatusTabUi();
          container.querySelectorAll('#tr2-kpis .tr2-kpi').forEach(c => {
            c.classList.toggle('is-selected', c.dataset.kpi === 'all');
          });
          currentPage = 1;
          applyFilters();
        });
      }
      return;
    }

    // Pagination calculations
    const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIndex = (currentPage - 1) * PER_PAGE;
    const endIndex   = Math.min(totalItems, startIndex + PER_PAGE);
    const pageData   = filteredTrainees.slice(startIndex, endIndex);

    // Rows rendering (8 Columns)
    tbody.innerHTML = pageData.map(t => {
      const init = initials(t.name);
      const targetHours = (t.requiredHours && t.requiredHours > 0) ? t.requiredHours : 600;
      const pct  = (targetHours > 0 && t.completedHours > 0)
        ? Math.min(100, Math.round((t.completedHours / targetHours) * 100))
        : 0;
      const barColor = BAR_COLOR(pct);
      const badgeCfg = STATUS_BADGES[t.status] || { cls: 'tr2-badge--undeployed', text: t.status };

      return `
        <tr data-id="${t.id}" style="${selectedIds.has(t.id) ? 'background:rgba(0,89,48,0.035);' : ''}">
          <!-- 0. Multi-Select Checkbox -->
          <td style="text-align:center;padding:14px 8px;" onclick="event.stopPropagation()">
            <input type="checkbox" class="tr2-row-select" data-id="${t.id}" ${selectedIds.has(t.id) ? 'checked' : ''} style="cursor:pointer;accent-color:#005930;width:16px;height:16px;vertical-align:middle;" />
          </td>

          <!-- 1. Student Trainee (with Avatar, Name, Email, & Neat Student ID micro-pill) -->
          <td>
            <div class="tr2-trainee-cell">
              ${t.avatar_url
                ? `<img src="${storageUrl(t.avatar_url)}" alt="${escapeHtml(t.name)}" class="tr2-trainee-avatar" onerror="this.onerror=null;this.outerHTML='<div class=\\'tr2-trainee-avatar--fallback\\'>${init}</div>';" />`
                : `<div class="tr2-trainee-avatar--fallback">${init}</div>`}
              <div class="tr2-trainee-info">
                <div class="tr2-trainee-name" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</div>
                <div class="tr2-trainee-meta">
                  <span class="tr2-trainee-email" title="${escapeHtml(t.email || '')}">${escapeHtml(t.email || 'No email')}</span>
                  ${REAL(t.studentId) ? `<span class="tr2-id-pill" title="Student ID Number">ID: ${escapeHtml(t.studentId)}</span>` : ''}
                </div>
              </div>
            </div>
          </td>

          <!-- 2. Year Level -->
          <td>
            <span style="font-size:0.925rem;font-weight:600;color:var(--text-primary);">${escapeHtml(t.year || '—')}</span>
          </td>

          <!-- 3. Section -->
          <td>
            ${REAL(t.section)
              ? `<span class="tr2-badge tr2-badge--section">Sec ${escapeHtml(t.section)}</span>`
              : `<span style="color:var(--text-tertiary);font-size:0.85rem;">—</span>`}
          </td>

          <!-- 4. Host Company -->
          <td>
            ${REAL(t.company)
              ? `<div class="tr2-company-cell">
                   <div class="tr2-company-name">
                     ${icon('building', 15)}
                     <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px;" title="${escapeHtml(t.company)}">${escapeHtml(t.company)}</span>
                   </div>
                   ${REAL(t.supervisor) ? `<div class="tr2-company-sub" title="Supervisor: ${escapeHtml(t.supervisor)}">${escapeHtml(t.supervisor)}</div>` : ''}
                 </div>`
              : (t.is_pulled_out && t.previous_company
                  ? `<div class="tr2-company-cell">
                       <span class="tr2-undeployed-pill">${icon('clock', 13)} Undeployed</span>
                       <span style="font-size:0.75rem;color:var(--text-tertiary);padding-left:18px;">(Prev: ${escapeHtml(t.previous_company)})</span>
                     </div>`
                  : `<span class="tr2-undeployed-pill">${icon('clock', 13)} Undeployed</span>`)}
          </td>

          <!-- 5. OJT Training Progress -->
          <td>
            ${(t.hasPlacement || (t.supervisorHours || 0) > 0) && t.requiredHours > 0 ? `
              <div class="tr2-prog-wrap">
                <div class="tr2-prog-header">
                  <span class="tr2-prog-hours">
                    <strong>${fmtHrs(t.completedHours)}</strong> / ${t.requiredHours}h
                    ${t.accreditedHours > 0 ? `<span style="font-size:0.72rem;color:#005930;font-weight:700;" title="${t.accreditedHours}h accredited from prior OJT">(+${t.accreditedHours}h)</span>` : ''}
                  </span>
                  <span class="tr2-prog-pct" style="color:${barColor};background:${pct >= 75 ? '#ECFDF5' : (pct >= 40 ? '#F0FDF4' : '#FEF3C7')};">${pct}%</span>
                </div>
                <div class="tr2-prog-track">
                  <div class="tr2-prog-fill" style="width:${pct}%;background:${barColor};"></div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:4px;font-size:0.71rem;color:var(--text-tertiary);font-weight:600;">
                  <span style="color:#005930;">Co: ${fmtHrs(t.companyHours ?? t.completedHours)}/${t.companyRequiredHours ?? 500}h</span>
                  <span>&middot;</span>
                  <span style="color:#0284C7;">Sup: ${fmtHrs(t.supervisorHours ?? 0)}/${t.supervisorRequiredHours ?? 100}h</span>
                </div>
              </div>
            ` : `
              <span style="font-size:0.85rem;color:var(--text-tertiary);font-style:italic;">—</span>
            `}
          </td>

          <!-- 6. Status & Badges -->
          <td style="white-space:nowrap;">
            ${t.approval_status === 'pending'
              ? `<span class="tr2-badge tr2-badge--warning">
                   <span class="tr2-badge-dot"></span>
                   <span>Pending Approval</span>
                 </span>`
              : `<span class="tr2-badge ${badgeCfg.cls}">
                   <span class="tr2-badge-dot"></span>
                   <span>${badgeCfg.text}</span>
                 </span>`}
            ${t.is_pulled_out ? `
              <div style="margin-top:4px;">
                <span class="badge" style="background:#FEE2E2;color:#991B1B;font-size:0.72rem;padding:3px 8px;font-weight:700;border-radius:4px;">
                  Pulled Out
                </span>
              </div>
            ` : ''}
            ${renderRequirementsIndicator(t)}
            ${t.hasPlacement && !t.is_pulled_out && t.approval_status !== 'pending' ? (
              t.schedule_status === 'confirmed'
                ? `<div style="margin-top:4px;"><span style="display:inline-flex;align-items:center;gap:4px;font-size:0.7rem;font-weight:600;padding:2px 7px;border-radius:4px;background:rgba(0,89,48,0.08);color:#005930;" title="${escapeHtml((Array.isArray(t.schedule_days) ? t.schedule_days.join(', ') : '') + ' ' + (t.shift_start || '') + '–' + (t.shift_end || ''))}">${icon('calendar', 11)} ${escapeHtml(t.shift_start || 'Set')}–${escapeHtml(t.shift_end || '')}</span></div>`
                : (t.schedule_status === 'requested'
                    ? `<div style="margin-top:4px;"><span style="display:inline-flex;align-items:center;gap:4px;font-size:0.7rem;font-weight:700;padding:2px 7px;border-radius:4px;background:rgba(217,119,6,0.12);color:#b45309;" title="Requested ${escapeHtml(t.schedule_request?.requested_at || 'recently')}">${icon('clock', 11)} Sched Requested</span></div>`
                    : `<div style="margin-top:4px;"><span style="display:inline-flex;align-items:center;gap:4px;font-size:0.7rem;font-weight:600;padding:2px 7px;border-radius:4px;background:rgba(100,116,139,0.12);color:#475569;">${icon('calendar', 11)} No Schedule</span></div>`)
            ) : ''}
            ${t.flag ? `<div style="margin-top:4px;"><span class="badge badge--error" style="font-size:0.72rem;padding:2px 8px;border-radius:4px;">${icon('alertTriangle', 12)} Flagged</span></div>` : ''}
          </td>

          <!-- 7. Actions Column -->
          <td style="text-align:right;white-space:nowrap;">
            <div class="tr2-actions-group">
              ${t.approval_status === 'pending' ? `
                <button class="tr2-btn-action tr2-approve-btn" data-id="${t.id}" data-name="${escapeHtml(t.name)}" style="background:#005930;color:#ffffff;border:1px solid #005930;box-shadow:0 1px 3px rgba(0,89,48,0.2);" title="Approve student registration">
                  ${icon('check', 14)} Approve
                </button>
                <button class="tr2-btn-action tr2-reject-btn" data-id="${t.id}" data-name="${escapeHtml(t.name)}" style="background:#FFF1F2;color:#E11D48;border:1px solid #FECDD3;" title="Reject student registration">
                  ${icon('x', 14)} Reject
                </button>
                <button class="tr2-btn-action tr2-view-btn" data-id="${t.id}" style="background:#F8FAFC;color:#334155;border:1px solid #CBD5E1;box-shadow:0 1px 2px rgba(0,0,0,0.03);" title="View Student Profile">
                  ${icon('eye', 14)} View
                </button>
              ` : `
                ${t.emergency_status && t.emergency_status !== 'none' ? `
                  <button class="btn btn--outline btn--sm tr2-emer-btn" data-id="${t.id}" style="padding:6px 10px;font-size:0.78rem;gap:5px;font-weight:700;color:${t.emergency_status === 'pending' ? '#b45309' : (t.emergency_status === 'on_leave' ? (t.emergency_request?.has_fit_to_work ? '#059669' : '#0284c7') : '#dc2626')};border-color:${t.emergency_status === 'pending' ? 'rgba(245,158,11,0.5)' : (t.emergency_status === 'on_leave' ? (t.emergency_request?.has_fit_to_work ? 'rgba(16,185,129,0.5)' : 'rgba(2,132,199,0.5)') : 'rgba(239,68,68,0.5)')};background:${t.emergency_status === 'pending' ? 'rgba(245,158,11,0.08)' : (t.emergency_request?.has_fit_to_work ? 'rgba(16,185,129,0.1)' : 'transparent')};" title="${t.emergency_request?.has_fit_to_work ? 'Fit-to-Work Clearance Uploaded' : 'Review Emergency / Leave Notice'}">
                    ${icon(t.emergency_request?.has_fit_to_work ? 'shieldCheck' : 'alertTriangle', 14)} ${t.emergency_status === 'pending' ? 'Notice' : (t.emergency_status === 'on_leave' ? (t.emergency_request?.has_fit_to_work ? 'Clearance' : 'On Leave') : 'Withdrawn')}
                  </button>
                ` : ''}
                ${t.pull_out_status && t.pull_out_status !== 'none' ? `
                  <button class="btn btn--outline btn--sm tr2-pullout-btn" data-id="${t.id}" style="padding:6px 10px;font-size:0.78rem;gap:5px;color:#b91c1c;border-color:rgba(185,28,28,0.45);font-weight:700;background:rgba(185,28,28,0.06);" title="Review OJT Pull-Out Request">
                    ${icon('fileText', 14)} ${t.pull_out_status === 'pending_supervisor' ? 'Pull-Out' : (t.pull_out_status === 'approved' ? 'Pulled Out' : 'Pull-Out Rec.')}
                  </button>
                ` : ''}
                ${t.company_user_id ? `
                  <button class="btn btn--outline btn--sm tr2-chat-co-btn" data-company-id="${t.company_user_id}" style="padding:6px 10px;font-size:0.8rem;gap:5px;color:#0284c7;border-color:rgba(2,132,199,0.35);font-weight:600;" title="Message Host Company (${escapeHtml(t.company || 'Company')})">
                    ${icon('building', 14)} Company
                  </button>
                ` : ''}
                <button class="btn btn--outline btn--sm tr2-chat-btn" data-id="${t.id}" style="padding:6px 11px;font-size:0.8rem;gap:5px;color:var(--color-primary);font-weight:600;" title="Message student">
                  ${icon('messageCircle', 14)} Message
                </button>
                <button class="btn btn--primary btn--sm tr2-view-btn" data-id="${t.id}" style="padding:6px 13px;font-size:0.82rem;gap:5px;font-weight:600;" title="View Trainee Profile">
                  ${icon('eye', 14)} View
                </button>
              `}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Wire up approve button clicks
    tbody.querySelectorAll('.tr2-approve-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.dataset.id, 10);
        const t = allTrainees.find(x => x.id === studentId);
        if (t) {
          openStudentApprovalModal({
            student: t,
            apiEndpoint: `/supervisor/trainees/${t.id}/approve`,
            onApproved: (res) => {
              showToast(res?.message || `${t.name} has been approved successfully!`, 'success');
              loadTrainees();
            }
          });
        }
      });
    });

    // Wire up reject button clicks
    tbody.querySelectorAll('.tr2-reject-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.dataset.id, 10);
        const t = allTrainees.find(x => x.id === studentId);
        if (t) {
          openStudentRejectionModal({
            student: t,
            apiEndpoint: `/supervisor/trainees/${t.id}/reject`,
            onRejected: (res) => {
              showToast(res?.message || `${t.name} registration declined.`, 'warning');
              loadTrainees();
            }
          });
        }
      });
    });

    // Wire up emergency review button clicks
    tbody.querySelectorAll('.tr2-emer-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.dataset.id, 10);
        const t = allTrainees.find(x => x.id === studentId);
        if (t) {
          openReviewEmergencyModal({
            trainee: t,
            onReviewed: () => {
              loadTrainees();
            }
          });
        }
      });
    });

    // Wire up pull-out review button clicks
    tbody.querySelectorAll('.tr2-pullout-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.dataset.id, 10);
        const t = allTrainees.find(x => x.id === studentId);
        if (t) {
          openReviewPullOutModal({
            trainee: t,
            onReviewed: () => {
              loadTrainees();
            }
          });
        }
      });
    });

    // Wire up company chat button clicks
    tbody.querySelectorAll('.tr2-chat-co-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const companyId = parseInt(btn.dataset.companyId, 10);
        if (companyId && window.openCompanyChat) {
          window.openCompanyChat(companyId);
        }
      });
    });

    // Wire up chat button clicks
    tbody.querySelectorAll('.tr2-chat-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.dataset.id, 10);
        openStudentChat(studentId);
      });
    });

    // Wire up view button clicks
    tbody.querySelectorAll('.tr2-view-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = allTrainees.find(x => x.id === parseInt(btn.dataset.id, 10));
        if (t) openModal(t);
      });
    });

    // Wire up row checkbox clicks
    tbody.querySelectorAll('.tr2-row-select').forEach(cb => {
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        const id = parseInt(cb.dataset.id, 10);
        if (cb.checked) {
          selectedIds.add(id);
        } else {
          selectedIds.delete(id);
        }
        const row = cb.closest('tr');
        if (row) {
          row.style.background = cb.checked ? 'rgba(0,89,48,0.035)' : '';
        }
        updateBatchBar();
      });
    });

    // Synchronize batch selection bar and master checkbox
    updateBatchBar();

    // Pagination info & controls
    paginationWrap.style.display = 'flex';
    pageInfo.innerHTML = `Showing <strong>${startIndex + 1}</strong>–<strong>${endIndex}</strong> of <strong>${totalItems}</strong> trainees`;

    renderPaginationControls(pageControls, totalPages);
  }

  /* ── Render pagination controls ── */
  function renderPaginationControls(containerEl, totalPages) {
    if (totalPages <= 1) {
      containerEl.innerHTML = '';
      return;
    }

    let html = '';

    // Previous Button
    html += `<button class="tr2-pg-btn" data-action="prev" ${currentPage === 1 ? 'disabled' : ''} aria-label="Previous page">
      ${icon('chevronLeft', 15)}
    </button>`;

    // Page Number Buttons
    for (let p = 1; p <= totalPages; p++) {
      if (totalPages > 6 && Math.abs(p - currentPage) > 2 && p !== 1 && p !== totalPages) {
        if (p === currentPage - 3 || p === currentPage + 3) {
          html += `<span class="tr2-pg-ellipsis">…</span>`;
        }
        continue;
      }
      html += `<button class="tr2-pg-btn ${p === currentPage ? 'tr2-pg-btn--active' : ''}" data-page="${p}">${p}</button>`;
    }

    // Next Button
    html += `<button class="tr2-pg-btn" data-action="next" ${currentPage === totalPages ? 'disabled' : ''} aria-label="Next page">
      ${icon('chevronRight', 15)}
    </button>`;

    containerEl.innerHTML = html;

    // Attach click events
    containerEl.querySelectorAll('button:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.action === 'prev') {
          currentPage = Math.max(1, currentPage - 1);
        } else if (btn.dataset.action === 'next') {
          currentPage = Math.min(totalPages, currentPage + 1);
        } else if (btn.dataset.page) {
          currentPage = parseInt(btn.dataset.page, 10);
        }
        renderTable();
      });
    });
  }

  /* ── Redesigned Profile Modal (Enlarged & Neat) ── */
  function openModal(t) {
    const root     = container.querySelector('#trainee-modal-root');
    const init     = initials(t.name);
    const targetHours = (t.requiredHours && t.requiredHours > 0) ? t.requiredHours : 600;
    const pct      = (targetHours > 0 && t.completedHours > 0)
      ? Math.min(100, Math.round((t.completedHours / targetHours) * 100))
      : 0;
    const badgeCfg = STATUS_BADGES[t.status] || { cls: 'tr2-badge--undeployed', text: t.status };
    const barColor = BAR_COLOR(pct);
    const info     = [t.course, t.year, t.section ? `Section ${t.section}` : null, t.studentId ? `ID: ${t.studentId}` : null].filter(REAL).join(' · ');

    const schedDays = Array.isArray(t.schedule_days) && t.schedule_days.length ? t.schedule_days.join(', ') : null;
    const shiftStr = t.shift_start && t.shift_end ? `${t.shift_start} – ${t.shift_end} (${t.daily_hours || 8}h/day)` : null;
    const lunchStr = t.has_lunch_break !== false && t.lunch_start ? `${t.lunch_start} – ${t.lunch_end} (1h break)` : null;
    const otStr = t.allow_overtime ? `Allowed (max ${t.max_overtime_hours || 2}h/day)` : (t.schedule_days ? 'Not permitted' : null);

    const placement = [
      REAL(t.company)        ? ['Host Company',       t.company]        : null,
      REAL(t.supervisor)     ? ['Company Supervisor', t.supervisor]     : null,
      REAL(t.startDate)      ? ['Start Date',         t.startDate]      : null,
      REAL(t.estimated_end_date || t.endDate) ? [t.estimated_end_date ? 'Target End Date' : 'End Date', t.estimated_end_date || t.endDate] : null,
      REAL(schedDays)        ? ['Working Days',       schedDays]        : null,
      REAL(shiftStr)         ? ['Shift Hours',        shiftStr]         : null,
      REAL(lunchStr)         ? ['Midday Lunch',       lunchStr]         : null,
      REAL(otStr)            ? ['Overtime Policy',    otStr]            : null,
      REAL(t.companyAddress) ? ['Location',           t.companyAddress] : null,
    ].filter(Boolean);

    const logsHtml = t.dailyLogs?.length
      ? t.dailyLogs.map(l => {
          const isAbsent = l.status === 'absent';
          const isExcused = l.status === 'excused';
          const isHalfDayAm = l.status === 'half_day_am';
          const isHalfDayPm = l.status === 'half_day_pm';
          const isPending = (l.approvalStatus || '') === 'pending_company';
          const isRejected = (l.approvalStatus || '') === 'rejected';

          let badgeText = 'recorded';
          let badgeClass = 'badge--warning';
          let hrsText = `${l.hoursCredited ?? l.hours}h`;

          if (l.isTimeoutIneligible) {
            const otVal = Number(l.overtimeHours || 0);
            const reg = Number((l.regularHours > 0 ? l.regularHours : (l.hours - otVal)) || 0);
            const cred = Number(l.hoursCredited || 0);
            const credOt = l.overtimeStatus === 'approved' ? otVal : 0;
            const pendingReg = Math.max(0, reg - Math.max(0, cred - credOt));
            const otNote = otVal > 0 ? ` + ${otVal.toFixed(1)}h OT` : '';
            badgeText = otVal > 0 ? `Unlogged Exit (+${otVal.toFixed(1)}h OT)` : 'Unlogged Exit';
            badgeClass = 'badge--danger';
            hrsText = `${cred.toFixed(1)}h (${pendingReg.toFixed(1)}h Ineligible${otNote})`;
          } else if (isAbsent) {
            badgeText = 'Absent';
            badgeClass = 'badge--danger';
            hrsText = '0h';
          } else if (isExcused) {
            badgeText = 'Excused';
            badgeClass = 'badge--neutral';
            hrsText = '0h';
          } else if (isHalfDayAm) {
            badgeText = 'Half Day (AM)';
            badgeClass = 'badge--primary';
          } else if (isHalfDayPm) {
            badgeText = 'Half Day (PM)';
            badgeClass = 'badge--primary';
          } else if (isPending) {
            const otVal = Number(l.overtimeHours || 0);
            const reg = Number((l.regularHours > 0 ? l.regularHours : (l.hours - otVal)) || 0).toFixed(1);
            badgeText = otVal > 0 ? `Pending Review (+${otVal.toFixed(1)}h OT)` : 'Pending Review';
            badgeClass = 'badge--warning';
            hrsText = otVal > 0 ? `${reg}h (Escrow) + ${otVal.toFixed(1)}h OT` : `${reg}h (Escrow)`;
          } else if (isRejected) {
            const cred = Number(l.hoursCredited || 0);
            badgeText = 'Rejected';
            badgeClass = 'badge--danger';
            hrsText = cred > 0 ? `${cred.toFixed(1)}h (PM Rejected)` : `${l.hours}h (Rejected)`;
          } else if (l.overtimeHours > 0) {
            const reg = Number((l.regularHours > 0 ? l.regularHours : (l.hours - l.overtimeHours)) || 0).toFixed(1);
            const ot = Number(l.overtimeHours).toFixed(1);
            badgeText = l.overtimeStatus === 'approved' ? `OT Approved (+${ot}h)` : (l.overtimeStatus === 'rejected' ? `OT Declined` : `OT Pending (+${ot}h)`);
            badgeClass = l.overtimeStatus === 'approved' ? 'badge--success' : (l.overtimeStatus === 'rejected' ? 'badge--danger' : 'badge--warning');
            hrsText = l.overtimeStatus === 'approved' ? `${(Number(reg) + Number(ot)).toFixed(1)}h` : `${reg}h`;
          } else {
            badgeText = escapeHtml(l.status || 'recorded');
            badgeClass = l.status === 'approved' ? 'badge--success' : 'badge--warning';
          }

          return `
          <div class="tr2-log-row">
            <span class="tr2-log-date">${l.date}</span>
            <span class="tr2-log-hrs">${hrsText}</span>
            <span class="tr2-log-task">${REAL(l.task) ? escapeHtml(l.task) : (l.outOfRangeReason ? `Off-site: ${escapeHtml(l.outOfRangeReason)}` : '—')}</span>
            <span class="badge ${badgeClass}" style="font-size:0.75rem;padding:2px 8px;font-weight:600;">${badgeText}</span>
          </div>`;
        }).join('')
      : `<p class="text-sm text-tertiary" style="padding:var(--space-3) 0;margin:0;">No daily time logs recorded yet.</p>`;

    root.innerHTML = `
      <div class="modal-backdrop" id="tr2-modal-bd">
        <div class="modal modal--scrollable" style="width:95vw;max-width:720px;border-radius:18px;box-shadow:var(--shadow-2xl);">
          <div class="modal__header" style="border-bottom:1px solid var(--border-default);padding:18px 24px;flex-shrink:0;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="modal__title" style="font-size:1.15rem;font-weight:700;">Trainee Academic Profile</span>
              <span class="tr2-id-pill">${escapeHtml(t.studentId || 'No ID')}</span>
            </div>
            <button class="modal__close" id="tr2-cls" style="cursor:pointer;" aria-label="Close modal">${icon('x', 18)}</button>
          </div>
          <div class="modal__body" style="padding:24px;flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;">

            <!-- Identity Header -->
            <div class="tr2-modal-id">
              ${t.avatar_url
                ? `<img src="${storageUrl(t.avatar_url)}" alt="${escapeHtml(t.name)}" class="tr2-modal-avatar" style="object-fit:cover;border:2px solid var(--border-default);" onerror="this.onerror=null;this.outerHTML='<div class=\\'tr2-modal-avatar\\' style=\\'background:var(--color-primary-bg);color:var(--color-primary);border:1px solid rgba(0,89,48,0.2);\\'>${init}</div>';" />`
                : `<div class="tr2-modal-avatar" style="background:var(--color-primary-bg);color:var(--color-primary);border:1px solid rgba(0,89,48,0.2);">${init}</div>`}
              <div class="tr2-modal-id__info">
                <h3>${escapeHtml(t.name)}</h3>
                ${info ? `<p style="font-size:0.9rem;color:var(--text-secondary);margin:0 0 6px;">${escapeHtml(info)}</p>` : ''}
                <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:4px;">
                  ${t.email ? `<span style="font-size:0.84rem;color:var(--text-secondary);display:inline-flex;align-items:center;gap:6px;">${icon('mail', 14)} ${escapeHtml(t.email)}</span>` : ''}
                  ${REAL(t.phone) ? `<span style="font-size:0.84rem;color:var(--text-secondary);display:inline-flex;align-items:center;gap:6px;">${icon('phone', 14)} ${escapeHtml(t.phone)}</span>` : ''}
                </div>
              </div>
              <span class="tr2-badge ${badgeCfg.cls}" style="align-self:flex-start;">
                <span class="tr2-badge-dot"></span>
                <span>${badgeCfg.text}</span>
              </span>
            </div>

            <!-- Pending Student Approval Banner -->
            ${t.approval_status === 'pending' ? `
              <div class="sp-pending-banner" style="margin-bottom:20px;">
                <div class="sp-pending-banner__left">
                  <div class="sp-pending-banner__icon">
                    ${icon('clock', 20)}
                  </div>
                  <div>
                    <h4 class="sp-pending-banner__title">Awaiting Supervisor Verification &amp; Approval</h4>
                    <p class="sp-pending-banner__desc">This student self-registered and is waiting for your authorization before they can log in, access assignments, and submit daily time records.</p>
                  </div>
                </div>
                <div class="sp-pending-banner__actions">
                  <button type="button" class="btn btn--sm tr2-modal-approve-btn" style="background:#005930;color:#ffffff;border:1px solid #005930;gap:6px;font-weight:600;padding:8px 14px;">
                    ${icon('check', 14)} Approve Trainee
                  </button>
                  <button type="button" class="btn btn--sm tr2-modal-reject-btn" style="background:#FFF1F2;color:#E11D48;border:1px solid #FECDD3;gap:5px;font-weight:600;padding:8px 12px;">
                    ${icon('x', 14)} Reject
                  </button>
                </div>
              </div>
            ` : ''}

            <!-- Emergency & Leave Banner if applicable -->
            ${t.emergency_status && t.emergency_status !== 'none' ? `
              <div style="background:rgba(239,68,68,0.05);border:1.5px solid rgba(239,68,68,0.25);border-left:4px solid #dc2626;border-radius:14px;padding:16px 18px;margin-bottom:20px;">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:flex-start;gap:12px;">
                    <div style="width:38px;height:38px;border-radius:10px;background:rgba(239,68,68,0.12);color:#dc2626;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                      ${icon('alertTriangle', 20)}
                    </div>
                    <div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="font-size:0.92rem;color:#b91c1c;">Emergency Notice / Medical Leave Active</strong>
                        <span class="badge ${STATUS_BADGES[t.status]?.cls || 'badge--warning'}" style="font-size:0.75rem;padding:3px 8px;">
                          ${t.status}
                        </span>
                      </div>
                      <p style="margin:6px 0 0;font-size:0.84rem;color:var(--text-secondary);line-height:1.4;">
                        ${t.emergency_request?.type === 'permanent_withdrawal' ? 'Permanent OJT Stoppage Notice' : 'Temporary Leave of Absence'} &bull; Category: <strong>${(t.emergency_request?.category || '').replace(/_/g, ' ').toUpperCase()}</strong>
                      </p>
                      ${t.emergency_request?.has_fit_to_work ? `
                        <div style="margin-top:8px;display:inline-flex;align-items:center;gap:6px;background:rgba(16,185,129,0.12);color:#065f46;border:1px solid rgba(16,185,129,0.3);padding:5px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;">
                          ${icon('shieldCheck', 15)} Fit-to-Work Clearance certificate submitted and awaiting review
                        </div>
                      ` : ''}
                      ${t.emergency_request?.reason ? `
                        <div style="margin-top:8px;font-size:0.82rem;color:var(--text-primary);background:var(--bg-card);padding:8px 12px;border-radius:8px;border:1px solid var(--border-default);">
                          <em>&ldquo;${escapeHtml(t.emergency_request.reason)}&rdquo;</em>
                        </div>
                      ` : ''}
                    </div>
                  </div>
                  <button class="btn btn--primary btn--sm tr2-modal-rev-emer-btn" style="gap:6px;background:${t.emergency_request?.has_fit_to_work ? '#059669' : '#dc2626'};border-color:${t.emergency_request?.has_fit_to_work ? '#059669' : '#dc2626'};font-size:0.82rem;font-weight:600;">
                    ${icon(t.emergency_request?.has_fit_to_work ? 'shieldCheck' : 'alertTriangle', 14)} ${t.emergency_request?.has_fit_to_work ? 'Inspect Fit-to-Work Clearance' : 'Review Emergency Decision'}
                  </button>
                </div>
              </div>
            ` : ''}

            <!-- Pull-Out Status Banner if applicable -->
            ${t.pull_out_status && t.pull_out_status !== 'none' ? `
              <div style="background:${t.pull_out_status === 'approved' ? 'rgba(16,185,129,0.06)' : 'rgba(245,158,11,0.06)'};border:1.5px solid ${t.pull_out_status === 'approved' ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'};border-left:4px solid ${t.pull_out_status === 'approved' ? '#059669' : '#d97706'};border-radius:14px;padding:16px 18px;margin-bottom:20px;">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:flex-start;gap:12px;">
                    <div style="width:38px;height:38px;border-radius:10px;background:${t.pull_out_status === 'approved' ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)'};color:${t.pull_out_status === 'approved' ? '#059669' : '#d97706'};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                      ${icon('fileText', 20)}
                    </div>
                    <div>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="font-size:0.92rem;color:${t.pull_out_status === 'approved' ? '#065F46' : '#92400e'};">
                          ${t.pull_out_status === 'approved' ? 'OJT Pull-Out Approved &middot; Cleared for Re-deployment' : (t.pull_out_status === 'pending_supervisor' ? 'Pull-Out Request Awaiting Your Review' : 'Pull-Out Under Dean Review')}
                        </strong>
                        <span class="badge" style="font-size:0.75rem;padding:3px 8px;background:${t.pull_out_status === 'approved' ? '#D1FAE5' : '#FEF3C7'};color:${t.pull_out_status === 'approved' ? '#065F46' : '#92400e'};">
                          ${t.pull_out_status.replace(/_/g, ' ').toUpperCase()}
                        </span>
                      </div>
                      <p style="margin:6px 0 0;font-size:0.84rem;color:var(--text-secondary);line-height:1.4;">
                        ${t.previous_company ? `Previous Host: <strong>${escapeHtml(t.previous_company)}</strong> &bull; ` : ''}Category: <strong>${(t.pull_out_request?.reason_category || '').replace(/_/g, ' ').toUpperCase()}</strong>
                        ${t.pull_out_request?.credited_hours !== null && t.pull_out_request?.credited_hours !== undefined ? ` &bull; Credited: <strong>${t.pull_out_request.credited_hours} hrs</strong>` : ''}
                      </p>
                    </div>
                  </div>
                  <button class="btn btn--outline btn--sm tr2-modal-rev-pullout-btn" style="gap:6px;color:#b91c1c;border-color:rgba(185,28,28,0.4);font-size:0.82rem;font-weight:600;">
                    ${icon('fileText', 14)} ${t.pull_out_status === 'pending_supervisor' ? 'Review & Recommend' : 'View Pull-Out Details'}
                  </button>
                </div>
              </div>
            ` : ''}

            <!-- Hours Progress (500h Company + 100h Supervisor = 600h Total) -->
            ${(() => {
              const compHrs = Number(t.companyHours ?? t.completedHours ?? 0);
              const compCap = Number(t.companyRequiredHours ?? 500) || 500;
              const compPct = Math.min(100, Math.round((compHrs / compCap) * 100));
              const supHrs = Number(t.supervisorHours ?? 0);
              const supCap = Number(t.supervisorRequiredHours ?? 100) || 100;
              const supPct = Math.min(100, Math.round((supHrs / supCap) * 100));
              const supRem = Math.max(0, Number((supCap - supHrs).toFixed(2)));
              const canAddSup = Boolean(t.isEligibleForSupervisorHours || t.status === 'Active OJT') && supRem > 0;
              return `
                <div class="tr2-modal-prog" style="background:var(--bg-secondary);padding:18px 20px;border-radius:14px;margin-bottom:20px;border:1px solid var(--border-default);">
                  <div class="tr2-modal-prog__labels" style="margin-bottom:8px;">
                    <span style="font-size:0.84rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em;">Total OJT Hours</span>
                    <strong style="color:${barColor};font-size:0.95rem;font-weight:700;">${fmtHrs(t.completedHours)} / ${targetHours} hrs · ${pct}%${!t.hasPlacement ? ' <span style="font-size:0.8rem;font-weight:500;color:var(--text-tertiary);">(Target)</span>' : ''}</strong>
                  </div>
                  <div class="tr2-prog-track" style="height:10px;background:var(--border-default);margin-bottom:14px;">
                    <div class="tr2-prog-fill" style="width:${pct}%;background:${barColor};"></div>
                  </div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <!-- Company Bucket (500h) -->
                    <div style="background:var(--bg-card,#fff);border:1px solid var(--border-default);border-radius:10px;padding:10px 12px;">
                      <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.76rem;margin-bottom:6px;">
                        <span style="font-weight:700;color:var(--text-secondary);">Company DTR</span>
                        <strong style="color:#005930;">${fmtHrs(compHrs)} / ${compCap}h</strong>
                      </div>
                      <div class="tr2-prog-track" style="height:6px;background:var(--border-default);">
                        <div class="tr2-prog-fill" style="width:${compPct}%;background:#005930;"></div>
                      </div>
                    </div>

                    <!-- Supervisor Bucket (100h) -->
                    <div style="background:var(--bg-card,#fff);border:1px solid rgba(2,132,199,0.28);border-radius:10px;padding:10px 12px;">
                      <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.76rem;margin-bottom:6px;gap:6px;">
                        <span style="font-weight:700;color:var(--text-secondary);">Supervisor (Events)</span>
                        <strong style="color:#0284C7;">${fmtHrs(supHrs)} / ${supCap}h</strong>
                      </div>
                      <div class="tr2-prog-track" style="height:6px;background:var(--border-default);margin-bottom:8px;">
                        <div class="tr2-prog-fill" style="width:${supPct}%;background:#0284C7;"></div>
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <span style="font-size:0.71rem;color:var(--text-tertiary);">${supRem > 0 ? `${fmtHrs(supRem)}h remaining` : '100h completed'}</span>
                        <button
                          type="button"
                          class="btn btn--outline btn--xs"
                          id="tr2-modal-add-sup-hrs-btn"
                          ${canAddSup ? '' : 'disabled'}
                          style="padding:3px 9px;font-size:0.73rem;font-weight:700;gap:4px;color:${canAddSup ? '#0284C7' : 'var(--text-tertiary)'};border-color:${canAddSup ? 'rgba(2,132,199,0.4)' : 'var(--border-default)'};background:${canAddSup ? 'rgba(2,132,199,0.06)' : 'transparent'};"
                          title="${canAddSup ? 'Credit supervisor hours for seminars or events' : (supRem <= 0 ? 'Student already reached 100/100 supervisor hours' : 'Only active OJT trainees can receive supervisor hours')}"
                        >
                          ${icon('plus', 12)} Add Hours
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            })()}

            <!-- OJT Requirements Section -->
            <div style="background:${
              t.requirements?.status === 'submitted' ? 'rgba(37,99,235,0.05)' :
              t.requirements?.status === 'verified'  ? 'rgba(22,163,74,0.05)' :
              t.requirements?.status === 'needs_revision' ? 'rgba(217,119,6,0.06)' :
              'rgba(2,132,199,0.05)'
            };border:1px solid ${
              t.requirements?.status === 'submitted' ? 'rgba(37,99,235,0.22)' :
              t.requirements?.status === 'verified'  ? 'rgba(22,163,74,0.22)' :
              t.requirements?.status === 'needs_revision' ? 'rgba(217,119,6,0.25)' :
              'rgba(2,132,199,0.22)'
            };border-radius:14px;padding:18px 20px;margin-bottom:20px;">
              
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px;">
                <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                  <div style="width:40px;height:40px;border-radius:10px;background:${
                    t.requirements?.status === 'verified' ? 'rgba(22,163,74,0.12)' :
                    t.requirements?.status === 'submitted' ? 'rgba(37,99,235,0.12)' :
                    'rgba(2,132,199,0.12)'
                  };color:${
                    t.requirements?.status === 'verified' ? '#16a34a' :
                    t.requirements?.status === 'submitted' ? '#2563eb' :
                    '#0284c7'
                  };display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                    ${icon(t.requirements?.status === 'verified' ? 'checkCircle' : 'folder', 20)}
                  </div>
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span style="font-size:0.88rem;font-weight:700;color:var(--text-primary);text-transform:uppercase;letter-spacing:0.04em;">
                        ${escapeHtml(t.requirements?.title || 'OJT Requirements Packet')}
                      </span>
                      ${t.requirements ? (
                        t.requirements.status === 'verified' ? `
                          <span class="badge badge--success" style="font-size:0.75rem;font-weight:700;padding:2px 8px;display:inline-flex;align-items:center;gap:4px;">
                            ${icon('checkCircle', 12)} All Documents Approved
                          </span>
                        ` : `
                          <span class="badge ${
                            t.requirements.status === 'submitted' ? 'badge--info' :
                            t.requirements.status === 'needs_revision' ? 'badge--warning' : 'badge--neutral'
                          }" style="font-size:0.74rem;text-transform:capitalize;font-weight:700;padding:2px 8px;">
                            ${t.requirements.status === 'submitted' ? 'Ready for Review' : (t.requirements.status === 'needs_revision' ? 'Revision Needed' : 'Not Submitted')}
                          </span>
                        `
                      ) : `
                        <span class="badge badge--neutral" style="font-size:0.74rem;font-weight:600;padding:2px 8px;">Not Assigned</span>
                      `}
                    </div>
                    <div style="font-size:0.84rem;color:var(--text-secondary);margin-top:3px;">
                      ${t.requirements?.status === 'verified'
                        ? `<span style="color:#16a34a;font-weight:600;">Verified &amp; Approved &middot; </span>`
                        : (t.requirements?.due_date ? `Due Date: <strong>${t.requirements.due_date}</strong> &middot; ` : '')}
                      ${Array.isArray(t.requirements?.items) ? `${t.requirements.items.length} required documents` : 'No checklist items assigned yet'}
                    </div>
                  </div>
                </div>

                <!-- Action Button in card -->
                <div>
                  <button type="button" class="btn btn--sm ${t.requirements?.status === 'submitted' ? 'btn--primary' : 'btn--outline'}" id="tr2-open-req-btn" style="gap:6px;font-size:0.84rem;font-weight:600;padding:7px 14px;">
                    ${t.requirements
                      ? (t.requirements.status === 'submitted' ? `${icon('checkSquare', 14)} Review Submission` : (t.requirements.status === 'verified' ? `${icon('checkCircle', 14)} View Verified Packet` : `${icon('list', 14)} Manage Packet`))
                      : `${icon('plus', 14)} Assign Requirements`
                    }
                  </button>
                </div>
              </div>

              <!-- Drive link sub-box -->
              <div style="background:var(--bg-card);border:1px solid var(--border-default);border-radius:10px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                  <span style="color:#0284c7;display:inline-flex;">${icon('externalLink', 15)}</span>
                  <div style="min-width:0;">
                    ${(t.requirements?.drive_url || t.requirements_drive_url) ? `
                      <a href="${t.requirements?.drive_url || t.requirements_drive_url}" target="_blank" rel="noopener" style="font-size:0.86rem;color:var(--text-primary);font-weight:600;text-decoration:underline;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${t.requirements?.drive_url || t.requirements_drive_url}">
                        ${escapeHtml(t.requirements?.drive_url || t.requirements_drive_url)}
                      </a>
                    ` : `
                      <span style="font-size:0.84rem;color:var(--text-tertiary);">No Google Drive link submitted by student yet</span>
                    `}
                  </div>
                </div>
                ${(t.requirements?.drive_url || t.requirements_drive_url) ? `
                  <a href="${t.requirements?.drive_url || t.requirements_drive_url}" target="_blank" rel="noopener" class="btn btn--ghost btn--xs" style="color:#0284c7;font-weight:700;font-size:0.8rem;gap:5px;white-space:nowrap;">
                    ${icon('externalLink', 12)} Open Folder
                  </a>
                ` : ''}
              </div>

              <!-- Instructions / remarks snippet -->
              ${t.requirements?.supervisor_remarks ? `
                <div style="margin-top:10px;font-size:0.82rem;color:#b45309;background:rgba(245,158,11,0.08);padding:8px 12px;border-radius:8px;border:1px solid rgba(245,158,11,0.2);">
                  <strong>Last Revision Note:</strong> ${escapeHtml(t.requirements.supervisor_remarks)}
                </div>
              ` : ''}
            </div>

            <!-- Placement Details -->
            <div class="tr2-modal-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <h4 class="tr2-modal-sec-title" style="margin-bottom:0;">${icon('building', 16)} Placement Information</h4>
                ${t.hasPlacement && !t.is_pulled_out && t.approval_status !== 'pending' ? `
                  <button type="button" class="btn btn--outline btn--sm tr2-modal-req-sched-btn" style="gap:5px;font-size:0.76rem;font-weight:700;padding:4px 10px;color:${t.has_confirmed_schedule ? '#005930' : '#b45309'};border-color:${t.has_confirmed_schedule ? 'rgba(0,89,48,0.35)' : 'rgba(217,119,6,0.45)'};background:${t.has_confirmed_schedule ? 'rgba(0,89,48,0.05)' : 'rgba(245,158,11,0.08)'};">
                    ${icon('calendar', 13)} ${t.has_confirmed_schedule ? 'Request Schedule Update' : (t.schedule_status === 'requested' ? 'Remind Company (Schedule)' : 'Request OJT Schedule')}
                  </button>
                ` : ''}
              </div>
              ${t.hasPlacement && !t.is_pulled_out && t.approval_status !== 'pending' && !t.has_confirmed_schedule ? `
                <div style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:${t.schedule_status === 'requested' ? 'rgba(245,158,11,0.08)' : 'rgba(100,116,139,0.07)'};border:1px solid ${t.schedule_status === 'requested' ? 'rgba(245,158,11,0.28)' : 'rgba(100,116,139,0.2)'};font-size:0.81rem;color:${t.schedule_status === 'requested' ? '#92400e' : 'var(--text-secondary)'};display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <span>
                    ${t.schedule_status === 'requested'
                      ? `<strong>Schedule Requested:</strong> Waiting for ${escapeHtml(t.company || 'the host company')} to submit working days &amp; shift hours (sent ${escapeHtml(t.schedule_request?.requested_at || 'recently')}).`
                      : `<strong>OJT Schedule Not Set:</strong> ${escapeHtml(t.company || 'The host company')} has not submitted this trainee's working days and shift hours yet.`}
                  </span>
                </div>
              ` : ''}
              ${placement.length ? `
                <div class="tr2-detail-grid">
                  ${placement.map(([k, v]) => `
                    <div class="tr2-detail-row">
                      <span>${escapeHtml(k)}</span>
                      <strong>${escapeHtml(v)}</strong>
                    </div>`).join('')}
                </div>` : `
                <div class="tr2-modal-empty" style="padding:18px;border:1px dashed var(--border-default);border-radius:12px;text-align:center;">
                  <p class="text-tertiary" style="margin:0;font-size:0.88rem;">No OJT host company placement recorded yet.</p>
                </div>`}
            </div>

            <!-- Flag alert -->
            ${t.flag ? `
              <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:10px;padding:12px 16px;display:flex;align-items:center;gap:10px;color:#DC2626;font-size:0.85rem;margin-bottom:20px;">
                ${icon('alertTriangle', 16)} <strong>Needs Review:</strong> Student time logs or progress require supervisor attention.
              </div>` : ''}

            <!-- Supervisor Hours History (Events & Seminars) -->
            <div class="tr2-modal-section" style="margin-bottom:20px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
                <h4 class="tr2-modal-sec-title" style="margin-bottom:0;">${icon('award', 16)} Supervisor Hours History (${fmtHrs(t.supervisorHours ?? 0)} / ${t.supervisorRequiredHours ?? 100}h)</h4>
                ${(t.isEligibleForSupervisorHours || t.status === 'Active OJT') && Number(t.remainingSupervisorHours ?? (100 - (t.supervisorHours || 0))) > 0 ? `
                  <button type="button" class="btn btn--outline btn--xs" id="tr2-hist-add-sup-btn" style="gap:4px;font-size:0.74rem;padding:4px 10px;font-weight:700;color:#0284C7;border-color:rgba(2,132,199,0.4);background:rgba(2,132,199,0.06);">
                    ${icon('plus', 12)} Add Entry
                  </button>
                ` : ''}
              </div>
              <div id="tr2-sup-hours-history" style="display:flex;flex-direction:column;gap:8px;">
                ${Array.isArray(t.supervisorHourLogs) && t.supervisorHourLogs.length ? t.supervisorHourLogs.map(entry => `
                  <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-default);background:var(--bg-secondary);display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                        <span style="font-size:0.76rem;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(2,132,199,0.12);color:#0369A1;">+${fmtHrs(entry.hours)}h</span>
                        <span style="font-size:0.76rem;font-weight:600;color:var(--text-tertiary);">${escapeHtml(entry.activity_date_fmt || entry.activity_date || '—')}</span>
                        ${entry.title ? `<strong style="font-size:0.84rem;color:var(--text-primary);">${escapeHtml(entry.title)}</strong>` : ''}
                      </div>
                      <div style="font-size:0.81rem;color:var(--text-secondary);margin-top:4px;line-height:1.4;">${escapeHtml(entry.reason || '')}</div>
                      <div style="font-size:0.71rem;color:var(--text-tertiary);margin-top:4px;">
                        Added by ${escapeHtml(entry.added_by || 'Supervisor')}${entry.is_edited ? ` · Edited by ${escapeHtml(entry.edited_by || 'Supervisor')} (${escapeHtml(entry.edited_at || '')})` : ''}
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                      <button type="button" class="btn btn--ghost btn--xs tr2-sup-edit-btn" data-entry-id="${entry.id}" title="Edit entry" style="padding:5px 7px;color:#0284C7;">
                        ${icon('edit', 14)}
                      </button>
                      <button type="button" class="btn btn--ghost btn--xs tr2-sup-del-btn" data-entry-id="${entry.id}" title="Remove entry" style="padding:5px 7px;color:#DC2626;">
                        ${icon('trash2', 14)}
                      </button>
                    </div>
                  </div>
                `).join('') : `
                  <p class="text-sm text-tertiary" style="padding:8px 0;margin:0;">No supervisor-credited hours recorded yet.</p>
                `}
              </div>
            </div>

            <!-- Daily Logs -->
            <div class="tr2-modal-section">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
                <h4 class="tr2-modal-sec-title" style="margin-bottom:0;">${icon('clock', 16)} Recent Daily Time Records</h4>
                <button type="button" class="btn btn--primary btn--sm js-print-trainee-dtr" style="gap:5px;font-size:0.75rem;padding:4px 11px;font-weight:700;background:#005930;color:#ffffff;border-color:#005930;">
                  ${icon('printer', 13)} Print Official DTR
                </button>
              </div>
              <div class="tr2-logs">${logsHtml}</div>
            </div>

          </div><!-- /.modal__body -->

          <!-- Actions Footer (Pinned) -->
          <div class="modal__footer" style="flex-shrink:0;border-top:1px solid var(--border-default);padding:14px 24px;display:flex;justify-content:flex-end;gap:10px;background:var(--bg-secondary);">
            <button class="btn btn--outline btn--sm" id="modal-close-btn" type="button" style="font-weight:600;font-size:0.86rem;">Close</button>
            ${t.approval_status === 'pending' ? `
              <button type="button" class="btn btn--sm tr2-modal-footer-reject-btn" style="background:#FFF1F2;color:#E11D48;border:1px solid #FECDD3;gap:5px;font-weight:600;font-size:0.86rem;">
                ${icon('x', 14)} Reject Registration
              </button>
              <button type="button" class="btn btn--primary btn--sm tr2-modal-footer-approve-btn" style="gap:6px;font-weight:600;background:#005930;border-color:#005930;font-size:0.86rem;">
                ${icon('check', 14)} Approve Student
              </button>
            ` : `
              ${(t.company_user_id || (t.company && t.company !== '—')) ? `
                <button type="button" class="btn btn--outline btn--sm tr2-modal-chat-co-btn" data-company-id="${t.company_user_id || ''}" style="gap:6px;color:#0284c7;border-color:rgba(2,132,199,0.35);font-size:0.86rem;font-weight:600;" title="Message Host Company (${escapeHtml(t.company || 'Company')})">
                  ${icon('building', 14)} Message Company
                </button>
              ` : ''}
              <button type="button" class="btn btn--primary btn--sm tr2-modal-chat-btn" data-id="${t.id}" style="gap:6px;font-size:0.86rem;font-weight:600;" title="Message Student (${escapeHtml(t.name)})">
                ${icon('messageCircle', 14)} Message Student
              </button>
            `}
          </div>
        </div>
      </div>`;

    const close = () => { root.innerHTML = ''; };
    root.querySelector('#tr2-cls').addEventListener('click', close);
    root.querySelector('#modal-close-btn').addEventListener('click', close);

    root.querySelector('.js-print-trainee-dtr')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `${icon('clock', 13)} Loading DTR...`;

      try {
        let logs = t.dailyLogs || [];
        try {
          const res = await apiGet(`/supervisor/monitoring/student/${t.id}/logs`);
          if (res && Array.isArray(res.data)) logs = res.data;
          else if (Array.isArray(res)) logs = res;
        } catch (_) {}

        const svUser = getState('user') || {};

        const studentData = {
          name: t.name || 'Student Trainee',
          student_id: t.studentId || ('CHMSU-' + (t.id || '')),
          program: t.course || t.program || 'Bachelor of Science in Information Technology',
          section: t.section || 'A',
          year_level: t.year || '4th Year',
          campus: t.campus || 'Alijis Campus, Bacolod City',
        };

        const companyData = {
          name: t.company && t.company !== '—' ? t.company : 'Host Training Establishment',
          department: t.department || 'OJT Training Division',
          supervisor_name: t.supervisor && t.supervisor !== '—' ? t.supervisor : 'Host Company Supervisor',
          supervisor_title: 'Internship Supervisor / Mentor',
        };

        const coordinatorData = {
          name: svUser.name || 'Prof. Mariene Labrador',
          title: svUser.role || 'OJT Academic Coordinator',
          college: 'College of Computer Studies',
          department: svUser.department || 'Department of Information Technology',
        };

        const deploymentData = {
          required_hours: t.requiredHours || 600,
          start_date: t.startDate || '',
        };

        openDtrPrintModal({
          student: studentData,
          company: companyData,
          coordinator: coordinatorData,
          deployment: deploymentData,
          logs: logs,
          progress: {
            completedHours: t.completedHours,
            requiredHours: t.requiredHours,
          },
          role: 'supervisor',
        });
      } catch (err) {
        showToast('Unable to prepare DTR printable view: ' + (err.message || 'Error'), 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    });

    const triggerApprove = () => {
      close();
      openStudentApprovalModal({
        student: t,
        apiEndpoint: `/supervisor/trainees/${t.id}/approve`,
        onApproved: (res) => {
          showToast(res?.message || `${t.name} has been approved successfully!`, 'success');
          loadTrainees();
        }
      });
    };

    const triggerReject = () => {
      close();
      openStudentRejectionModal({
        student: t,
        apiEndpoint: `/supervisor/trainees/${t.id}/reject`,
        onRejected: (res) => {
          showToast(res?.message || `${t.name} registration declined.`, 'warning');
          loadTrainees();
        }
      });
    };

    root.querySelector('.tr2-modal-approve-btn')?.addEventListener('click', triggerApprove);
    root.querySelector('.tr2-modal-footer-approve-btn')?.addEventListener('click', triggerApprove);
    root.querySelector('.tr2-modal-reject-btn')?.addEventListener('click', triggerReject);
    root.querySelector('.tr2-modal-footer-reject-btn')?.addEventListener('click', triggerReject);
    root.querySelector('.tr2-modal-rev-emer-btn')?.addEventListener('click', () => {
      close();
      openReviewEmergencyModal({
        trainee: t,
        onReviewed: () => {
          loadTrainees();
        }
      });
    });
    root.querySelector('.tr2-modal-rev-pullout-btn')?.addEventListener('click', () => {
      close();
      openReviewPullOutModal({
        trainee: t,
        onReviewed: () => {
          loadTrainees();
        }
      });
    });
    root.querySelector('.tr2-modal-req-sched-btn')?.addEventListener('click', () => {
      close();
      openScheduleRequestModal({
        students: [t],
        onRequested: (res) => {
          showToast(res?.message || 'OJT schedule request sent to host company!', 'success');
          loadTrainees();
        }
      });
    });
    root.querySelector('.tr2-modal-chat-co-btn')?.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      let compId = t.company_user_id;
      if (!compId && t.company && t.company !== '—') {
        try {
          const companiesRes = await apiGet('/chat/companies', { bypassCache: true });
          const found = (companiesRes?.data || []).find(c =>
            (c.name && c.name.toLowerCase().includes(t.company.toLowerCase())) ||
            (c.company_name && c.company_name.toLowerCase().includes(t.company.toLowerCase()))
          );
          if (found) compId = found.id;
        } catch (_) {}
      }
      close();
      if (compId && window.openCompanyChat) {
        window.openCompanyChat(compId);
      } else if (window.openChat) {
        window.openChat();
      }
    });
    root.querySelector('#tr2-open-req-btn')?.addEventListener('click', () => {
      close();
      if (t.requirements) {
        openReviewRequirementsModal({
          requirement: t.requirements,
          studentName: t.name,
          requirementsDriveUrl: t.requirements.drive_url || t.requirements_drive_url || '',
          masterDriveUrl: t.requirements.master_drive_url || '',
          onReviewed: () => {
            loadTrainees();
          },
          onReassign: () => {
            openAssignRequirementsModal({
              studentId: t.id,
              studentName: t.name,
              program: t.course || '',
              masterDriveUrl: t.requirements.master_drive_url || '',
              onAssigned: () => {
                loadTrainees();
              }
            });
          }
        });
      } else {
        openAssignRequirementsModal({
          studentId: t.id,
          studentName: t.name,
          program: t.course || '',
          onAssigned: () => {
            loadTrainees();
          }
        });
      }
    });
    root.querySelector('.tr2-modal-chat-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
      if (window.openStudentChat) {
        window.openStudentChat(t.id);
      } else {
        openStudentChat(t.id);
      }
    });
    const refreshAndReopenModal = async (toastMsg, toastType = 'success') => {
      if (toastMsg) showToast(toastMsg, toastType);
      close();
      await loadTrainees();
      const updated = allTrainees.find(x => x.id === t.id);
      if (updated) openModal(updated);
    };

    const openAddSingleSupHours = () => {
      openSupervisorHoursModal({
        mode: 'single',
        student: t,
        onSaved: (res) => refreshAndReopenModal(res?.message || 'Supervisor hours credited!'),
      });
    };

    root.querySelector('#tr2-modal-add-sup-hrs-btn')?.addEventListener('click', openAddSingleSupHours);
    root.querySelector('#tr2-hist-add-sup-btn')?.addEventListener('click', openAddSingleSupHours);

    root.querySelectorAll('.tr2-sup-edit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const entryId = parseInt(btn.dataset.entryId, 10);
        const entry = (t.supervisorHourLogs || []).find(e => e.id === entryId);
        if (!entry) return;
        openEditSupervisorHourModal({
          student: t,
          entry,
          onSaved: (res) => refreshAndReopenModal(res?.message || 'Supervisor hour entry updated!'),
        });
      });
    });

    root.querySelectorAll('.tr2-sup-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const entryId = parseInt(btn.dataset.entryId, 10);
        const entry = (t.supervisorHourLogs || []).find(e => e.id === entryId);
        if (!entry) return;
        openDeleteSupervisorHourConfirm({
          student: t,
          entry,
          onDeleted: (res) => refreshAndReopenModal(res?.message || 'Supervisor hour entry removed.', 'warning'),
        });
      });
    });

    root.querySelector('#tr2-modal-bd').addEventListener('click', e => {
      if (e.target.id === 'tr2-modal-bd') close();
    });
  }

  async function openStudentChat(studentId) {
    if (window.openStudentChat) {
      window.openStudentChat(studentId);
      return;
    }
    try {
      const res = await apiGet(`/chat/init/coordinator/${studentId}`);
      if (res?.key && window.openChat) {
        window.openChat(res.key);
      }
    } catch (err) {
      console.error('Failed to open chat with student:', err);
    }
  }

  // ── Reactive Real-Time Event Listener ──
  const onTraineesRefresh = () => {
    if (document.body.contains(container)) {
      loadTrainees();
    }
  };
  if (container._refreshHandler) {
    window.removeEventListener('hireme:trainees-refresh', container._refreshHandler);
  }
  container._refreshHandler = onTraineesRefresh;
  window.addEventListener('hireme:trainees-refresh', onTraineesRefresh);
}
