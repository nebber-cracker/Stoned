/**
 * CHMSU HireMe — OJT Trainees & Workforce Operations Hub (Company Portal)
 * Professional UI/UX Redesign: Operational Pulse, Department Streams, Unified Roster,
 * Live Trainee Dossier, and High-Precision Performance Appraisal Workflow.
 */

import { icon } from '../components/icons.js';
import { apiGet, apiPost, apiCache, storageUrl, directStorageUrl } from '../api/client.js';
import { openSetOjtScheduleModal } from '../components/ojt-schedule-modal.js';
import { openDtrPrintModal } from '@shared/dtr-print-modal.js';

export async function renderOjtTrainees(container) {
  // State
  let rawData = [];
  let activeViewMode = 'departments'; // 'departments' | 'roster'
  let activeStageFilter = 'all'; // 'all' | 'action_required' | 'hours_completed' | 'in_progress' | 'evaluated'
  let activeDeptFilter = 'all';
  let activeSortBy = 'progress_desc'; // 'progress_desc' | 'name_asc' | 'status'
  let searchQuery = '';
  let selectedTraineeForDossier = null;

  container.innerHTML = `
    <!-- ═══ Scoped Corporate Workforce Styles ═══ -->
    <style id="ojt-company-trainees-styles">
      .co-trainees-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
        padding-bottom: 50px;
        color: var(--text-primary);
        font-family: inherit;
      }

      /* ── Executive Header ── */
      .co-trainees-masthead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        padding: 4px 0 2px 0;
      }
      .co-trainees-masthead__left {
        max-width: 680px;
      }
      .co-tagline {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--color-primary, #005930);
        margin-bottom: 5px;
      }
      .co-tagline__pulse {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--color-primary, #005930);
        box-shadow: 0 0 0 3px rgba(0, 89, 48, 0.15);
      }
      .co-trainees-title {
        font-size: 1.55rem;
        font-weight: 700;
        color: var(--text-primary);
        margin: 0 0 5px 0;
        line-height: 1.25;
        letter-spacing: -0.015em;
      }
      .co-trainees-subtitle {
        font-size: 0.86rem;
        color: var(--text-secondary);
        margin: 0;
        line-height: 1.45;
      }
      .co-trainees-actions {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      /* ── Urgent Action Alert Ribbon ── */
      .co-action-ribbon {
        display: none;
        align-items: center;
        justify-content: space-between;
        background: #FFFBEB;
        border: 1px solid rgba(245, 158, 11, 0.35);
        border-left: 4px solid #F59E0B;
        border-radius: 10px;
        padding: 12px 18px;
        box-shadow: 0 2px 8px rgba(245, 158, 11, 0.06);
        animation: fadeIn 0.2s ease-out;
      }
      .co-action-ribbon__left {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .co-action-ribbon__icon {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.15);
        color: #B45309;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.1rem;
        font-weight: 700;
        flex-shrink: 0;
      }

      /* ── Workforce Operational Pulse Strip ── */
      .co-pulse-strip {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
      }
      .co-pulse-card {
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        cursor: pointer;
        position: relative;
        transition: all 0.18s ease;
        box-shadow: 0 1px 3px rgba(0,0,0,0.02);
      }
      .co-pulse-card:hover {
        border-color: var(--color-primary, #005930);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0,0,0,0.04);
      }
      .co-pulse-card--active {
        border-color: var(--color-primary, #005930);
        background: #F8FAF9;
        box-shadow: 0 0 0 1.5px var(--color-primary, #005930), 0 4px 12px rgba(0,89,48,0.08);
      }
      .co-pulse-card__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
      }
      .co-pulse-card__icon-box {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .co-pulse-card__label-tag {
        font-size: 0.68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--text-tertiary);
      }
      .co-pulse-card__value {
        font-size: 1.55rem;
        font-weight: 700;
        color: var(--text-primary);
        line-height: 1.15;
        font-feature-settings: 'tnum';
      }
      .co-pulse-card__title {
        font-size: 0.82rem;
        font-weight: 600;
        color: var(--text-primary);
        margin-top: 3px;
      }
      .co-pulse-card__desc {
        font-size: 0.72rem;
        color: var(--text-secondary);
        margin-top: 2px;
      }

      @media (max-width: 980px) {
        .co-pulse-strip {
          grid-template-columns: repeat(2, 1fr);
        }
      }
      @media (max-width: 580px) {
        .co-pulse-strip {
          grid-template-columns: 1fr;
        }
      }

      /* ── Operations Command Toolbar ── */
      .co-command-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 10px;
        padding: 10px 14px;
      }
      .co-command-search {
        position: relative;
        flex: 1;
        min-width: 240px;
        max-width: 380px;
      }
      .co-command-search input {
        width: 100%;
        padding: 8px 12px 8px 34px;
        font-size: 0.84rem;
        border: 1px solid var(--border-default, #E2E8F0);
        border-radius: 7px;
        background: #FAFBFD;
        color: var(--text-primary);
        transition: all 0.15s ease;
      }
      .co-command-search input:focus {
        outline: none;
        background: #ffffff;
        border-color: var(--color-primary, #005930);
        box-shadow: 0 0 0 3px rgba(0,89,48,0.08);
      }
      .co-command-search__icon {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--text-tertiary);
        pointer-events: none;
      }
      .co-command-filters {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .co-select-compact {
        font-size: 0.82rem;
        padding: 7px 11px;
        border-radius: 7px;
        border: 1px solid var(--border-default, #E2E8F0);
        background: #ffffff;
        color: var(--text-primary);
        font-weight: 500;
        cursor: pointer;
      }
      .co-view-toggle {
        display: inline-flex;
        background: #F1F4F8;
        border-radius: 7px;
        padding: 2px;
        border: 1px solid var(--border-default, #E2E8F0);
      }
      .co-view-toggle__btn {
        background: transparent;
        border: none;
        padding: 5px 10px;
        border-radius: 5px;
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--text-secondary);
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 5px;
        transition: all 0.12s ease;
      }
      .co-view-toggle__btn--active {
        background: #ffffff;
        color: var(--color-primary, #005930);
        box-shadow: 0 1px 2px rgba(0,0,0,0.05);
      }

      /* ── Dual Workspace Body ── */
      .co-workspace-layout {
        display: flex;
        gap: 18px;
        align-items: flex-start;
        position: relative;
      }
      .co-main-pane {
        flex: 1;
        min-width: 0;
      }
      .co-dossier-pane {
        width: 375px;
        flex-shrink: 0;
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 4px 16px rgba(0,0,0,0.05);
        display: none;
        flex-direction: column;
        position: sticky;
        top: 80px;
        max-height: calc(100vh - 100px);
      }
      .co-dossier-pane--visible {
        display: flex;
      }

      @media (max-width: 1100px) {
        .co-workspace-layout {
          flex-direction: column;
        }
        .co-dossier-pane {
          width: 100%;
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          top: auto;
          max-height: 85vh;
          border-radius: 18px 18px 0 0;
          z-index: 999;
          box-shadow: 0 -10px 30px rgba(0,0,0,0.2);
        }
      }

      /* ── Stream & Department Cards ── */
      .co-stream-card {
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 12px;
        overflow: hidden;
        margin-bottom: 16px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.02);
      }
      .co-stream-header {
        padding: 16px 20px;
        background: #FAFBFD;
        border-bottom: 1px solid var(--border-light, #E2E8F0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        user-select: none;
      }
      .co-stream-header:hover {
        background: #F8FAF9;
      }
      .co-stream-body {
        padding: 12px 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      /* ── Trainee Item Row ── */
      .co-trainee-row {
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 10px;
        padding: 12px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        transition: all 0.15s ease;
        cursor: pointer;
      }
      .co-trainee-row:hover {
        border-color: rgba(0,89,48,0.3);
        box-shadow: 0 2px 8px rgba(0,0,0,0.03);
      }
      .co-trainee-row.is-active-inspected {
        border-color: var(--color-primary, #005930);
        background: #F8FAF9;
        box-shadow: 0 0 0 1.5px var(--color-primary, #005930);
      }

      /* ── Roster Table View ── */
      .co-roster-frame {
        background: #ffffff;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 1px 3px rgba(0,0,0,0.02);
      }
      .co-roster-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.85rem;
      }
      .co-roster-table th {
        background: #FAFBFD;
        padding: 11px 14px;
        text-align: left;
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--text-secondary);
        border-bottom: 1px solid var(--border-light, #E2E8F0);
        white-space: nowrap;
      }
      .co-roster-table td {
        padding: 12px 14px;
        border-bottom: 1px solid #F3F5F9;
        color: var(--text-primary);
        vertical-align: middle;
      }
      .co-roster-table tbody tr {
        transition: background-color 0.12s ease;
        cursor: pointer;
      }
      .co-roster-table tbody tr:hover {
        background-color: #F8FAF9;
      }
      .co-roster-table tbody tr.is-active-inspected {
        background-color: rgba(0,89,48,0.07);
        border-left: 3px solid var(--color-primary, #005930);
      }

      /* ── Status Pills & Gauges ── */
      .co-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 700;
        white-space: nowrap;
      }
      .co-status-pill--action {
        background: rgba(245, 158, 11, 0.12);
        color: #B45309;
        border: 1px solid rgba(245, 158, 11, 0.3);
      }
      .co-status-pill--done {
        background: rgba(16, 185, 129, 0.1);
        color: #065F46;
        border: 1px solid rgba(16, 185, 129, 0.25);
      }
      .co-status-pill--ready {
        background: rgba(0, 89, 48, 0.09);
        color: var(--color-primary, #005930);
        border: 1px solid rgba(0, 89, 48, 0.2);
      }
      .co-status-pill--progress {
        background: #F1F4F8;
        color: var(--text-secondary);
        border: 1px solid #E2E5EE;
      }

      .co-hours-gauge {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 120px;
      }
      .co-hours-gauge__track {
        height: 5px;
        width: 100%;
        background: #E8ECEF;
        border-radius: 99px;
        overflow: hidden;
      }
      .co-hours-gauge__fill {
        height: 100%;
        border-radius: 99px;
        transition: width 0.3s ease;
      }
      .co-hours-gauge__meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.7rem;
        color: var(--text-secondary);
      }

      /* ── Trainee Dossier Drawer Styling ── */
      .co-dossier__header {
        padding: 14px 18px;
        background: #FAFBFD;
        border-bottom: 1px solid var(--border-light, #E2E8F0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .co-dossier__body {
        padding: 18px;
        overflow-y: auto;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .co-dossier__hero {
        display: flex;
        align-items: center;
        gap: 12px;
        padding-bottom: 14px;
        border-bottom: 1px solid var(--border-light, #E2E8F0);
      }
      .co-dossier__avatar {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        background: rgba(0,89,48,0.1);
        color: var(--color-primary, #005930);
        font-size: 1rem;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .co-dossier__box {
        background: #FAFBFD;
        border: 1px solid var(--border-light, #E2E8F0);
        border-radius: 8px;
        padding: 12px;
      }
      .co-dossier__box-title {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--text-tertiary);
        margin-bottom: 6px;
        display: flex;
        align-items: center;
        gap: 6px;
      }

      /* ── Responsive Trainee Row & Console Optimizations ── */
      @media (max-width: 900px) {
        .co-trainee-row {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 12px !important;
          padding: 14px 14px 12px !important;
        }
        .co-trainee-row__info {
          width: 100% !important;
          flex: none !important;
        }
        .co-trainee-row__gauge {
          width: 100% !important;
          min-width: 0 !important;
          flex: none !important;
        }
        .co-trainee-row__actions {
          display: flex !important;
          flex-wrap: wrap !important;
          gap: 8px !important;
          width: 100% !important;
          padding-top: 10px !important;
          border-top: 1px solid var(--border-light, #E2E8F0) !important;
        }
        .co-trainee-row__actions .btn {
          flex: 1 1 calc(50% - 8px) !important;
          min-height: 38px !important;
          justify-content: center !important;
        }
        .co-stream-header {
          padding: 12px 14px !important;
        }
        .co-command-bar {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 10px !important;
        }
        .co-command-search {
          max-width: 100% !important;
          width: 100% !important;
        }
        .co-command-filters {
          width: 100% !important;
          display: flex !important;
          flex-wrap: wrap !important;
          gap: 8px !important;
        }
        .co-select-compact {
          flex: 1 1 140px !important;
          min-width: 0 !important;
          height: 38px !important;
        }
        .co-view-toggle {
          width: 100% !important;
          display: flex !important;
        }
        .co-view-toggle__btn {
          flex: 1 !important;
          justify-content: center !important;
          min-height: 34px !important;
        }
      }

      @media (max-width: 768px) {
        .co-trainees-masthead {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 14px !important;
        }
        .co-trainees-actions {
          width: 100% !important;
        }
        .co-trainees-actions .btn {
          flex: 1 1 auto !important;
          min-height: 40px !important;
          justify-content: center !important;
        }
        .co-action-ribbon {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 10px !important;
          padding: 12px 14px !important;
        }
        .co-action-ribbon button {
          width: 100% !important;
          justify-content: center !important;
          min-height: 38px !important;
        }
      }

      @media (max-width: 576px) {
        .co-trainee-row__actions .btn {
          flex: 1 1 100% !important;
        }
        .co-pulse-strip {
          grid-template-columns: repeat(2, 1fr) !important;
          gap: 8px !important;
        }
        .co-pulse-card {
          padding: 10px 12px !important;
        }
        .co-pulse-card__value {
          font-size: 1.25rem !important;
        }
        .co-pulse-card__title {
          font-size: 0.78rem !important;
        }
        .co-pulse-card__desc {
          font-size: 0.68rem !important;
          line-height: 1.2 !important;
        }
      }

      @media (max-width: 360px) {
        .co-pulse-strip {
          grid-template-columns: 1fr !important;
          gap: 6px !important;
        }
        .co-trainees-title {
          font-size: 1.25rem !important;
        }
      }
    </style>

    <div class="co-trainees-page">
      <!-- ═══ 1. Executive Operations Masthead ═══ -->
      <div class="co-trainees-masthead">
        <div class="co-trainees-masthead__left">
          <div class="co-tagline">
            <span class="co-tagline__pulse"></span>
            <span>Workforce & Internship Operations Console</span>
          </div>
          <h1 class="co-trainees-title">OJT Trainees Management</h1>
          <p class="co-trainees-subtitle">
            Oversee active university interns, verify scheduled shifts, track completed practicum hours, and complete official student performance appraisals.
          </p>
        </div>
        <div class="co-trainees-actions">
          <button class="btn btn--outline btn--sm" id="btn-refresh-trainees" style="gap:6px;">
            ${icon('refreshCw', 14)} Refresh Roster
          </button>
          <a href="#/ojt-slots" class="btn btn--primary btn--sm" style="gap:6px;">
            ${icon('briefcase', 14)} Manage OJT Openings
          </a>
        </div>
      </div>

      <!-- ═══ 2. Urgent Action Alert Ribbon (Appears when evaluations are pending) ═══ -->
      <div class="co-action-ribbon" id="co-action-ribbon">
        <div class="co-action-ribbon__left">
          <div class="co-action-ribbon__icon">${icon('star', 18)}</div>
          <div>
            <div style="font-weight:700;font-size:0.9rem;color:#92400E;">
              <span id="ribbon-pending-count">0</span> Performance Evaluation(s) Awaiting Your Review
            </div>
            <div style="font-size:0.78rem;color:#B45309;margin-top:2px;">
              CHMSU OJT Coordinators have requested official employer assessments for trainees who have completed their required practicum hours.
            </div>
          </div>
        </div>
        <button class="btn btn--sm" id="btn-ribbon-filter-action" style="background:#B45309;border-color:#B45309;color:#ffffff;font-size:0.78rem;font-weight:700;padding:6px 14px;white-space:nowrap;">
          View Action Items
        </button>
      </div>

      <!-- ═══ 2b. Schedule Request Alert Ribbon (Appears when coordinators requested trainee schedules) ═══ -->
      <div class="co-action-ribbon" id="co-sched-ribbon" style="display:none;background:#EFF6FF;border-color:rgba(37,99,235,0.3);border-left-color:#2563EB;">
        <div class="co-action-ribbon__left">
          <div class="co-action-ribbon__icon" style="background:rgba(37,99,235,0.12);color:#1D4ED8;">${icon('calendar', 18)}</div>
          <div>
            <div style="font-weight:700;font-size:0.9rem;color:#1E3A8A;">
              <span id="ribbon-sched-count">0</span> Trainee OJT Schedule(s) Requested by Coordinator
            </div>
            <div style="font-size:0.78rem;color:#1D4ED8;margin-top:2px;">
              CHMSU OJT Coordinators requested official working days and shift hours for these interns.
            </div>
          </div>
        </div>
        <button class="btn btn--sm" id="btn-sched-ribbon-filter" style="background:#1D4ED8;border-color:#1D4ED8;color:#ffffff;font-size:0.78rem;font-weight:700;padding:6px 14px;white-space:nowrap;">
          View Requests
        </button>
      </div>

      <!-- ═══ 3. Workforce Operational Pulse Strip ═══ -->
      <div class="co-pulse-strip" id="co-pulse-strip">
        <!-- Metric 1: Total Interns -->
        <div class="co-pulse-card co-pulse-card--active" data-pulse-filter="all">
          <div class="co-pulse-card__header">
            <div class="co-pulse-card__icon-box" style="background:rgba(0,89,48,0.08);color:var(--color-primary, #005930);">
              ${icon('users', 16)}
            </div>
            <span class="co-pulse-card__label-tag">Roster</span>
          </div>
          <div class="co-pulse-card__value" id="stat-total-trainees">—</div>
          <div class="co-pulse-card__title">Total Active Interns</div>
          <div class="co-pulse-card__desc">Deployed across company departments</div>
        </div>

        <!-- Metric 2: Department Postings -->
        <div class="co-pulse-card" data-pulse-filter="postings">
          <div class="co-pulse-card__header">
            <div class="co-pulse-card__icon-box" style="background:#F1F4F8;color:var(--text-secondary);">
              ${icon('briefcase', 16)}
            </div>
            <span class="co-pulse-card__label-tag">Streams</span>
          </div>
          <div class="co-pulse-card__value" id="stat-active-postings">—</div>
          <div class="co-pulse-card__title">Department Roles</div>
          <div class="co-pulse-card__desc">Positions with deployed trainees</div>
        </div>

        <!-- Metric 3: Hours Completed -->
        <div class="co-pulse-card" data-pulse-filter="hours_completed">
          <div class="co-pulse-card__header">
            <div class="co-pulse-card__icon-box" style="background:rgba(16,185,129,0.1);color:#065F46;">
              ${icon('checkCircle', 16)}
            </div>
            <span class="co-pulse-card__label-tag">Qualified</span>
          </div>
          <div class="co-pulse-card__value" id="stat-hours-completed" style="color:#065F46;">—</div>
          <div class="co-pulse-card__title">Hours Fulfilled</div>
          <div class="co-pulse-card__desc">Reached 100% required training hours</div>
        </div>

        <!-- Metric 4: Pending Evaluations -->
        <div class="co-pulse-card" data-pulse-filter="action_required">
          <div class="co-pulse-card__header">
            <div class="co-pulse-card__icon-box" style="background:rgba(245,158,11,0.12);color:#B45309;">
              <span style="display:inline-flex;align-items:center;justify-content:center;">${icon('star', 16)}</span>
            </div>
            <span class="co-pulse-card__label-tag" style="color:#B45309;">Action Required</span>
          </div>
          <div class="co-pulse-card__value" id="stat-pending-evals" style="color:#B45309;">0</div>
          <div class="co-pulse-card__title">Appraisals Pending</div>
          <div class="co-pulse-card__desc">Awaiting your supervisor scoring</div>
        </div>
      </div>

      <!-- ═══ 4. Command Toolbar ═══ -->
      <div class="co-command-bar">
        <div class="co-command-search">
          <span class="co-command-search__icon">${icon('search', 14)}</span>
          <input id="co-trainee-search-input" placeholder="Search by intern name, academic program, student ID, or role..." />
        </div>

        <div class="co-command-filters">
          <!-- Stage Filter -->
          <select class="co-select-compact" id="co-stage-filter" title="Filter by Practicum / Appraisal State">
            <option value="all">All Interns</option>
            <option value="schedule_requested">Schedule Requested by Coordinator</option>
            <option value="schedule_missing">Missing Work Schedule</option>
            <option value="action_required">Action Required (Pending Appraisal)</option>
            <option value="hours_completed">Hours Completed (100%)</option>
            <option value="in_progress">Currently Rendering Hours</option>
            <option value="evaluated">Certified & Evaluated</option>
          </select>

          <!-- Department Filter -->
          <select class="co-select-compact" id="co-dept-filter" title="Filter by Department Role">
            <option value="all">All Departments</option>
          </select>

          <!-- Sort Selector -->
          <select class="co-select-compact" id="co-sort-filter" title="Sort interns list">
            <option value="progress_desc">Hours Progress: High to Low</option>
            <option value="name_asc">Intern Name: A to Z</option>
            <option value="status">Urgency Status</option>
          </select>

          <!-- View Switcher -->
          <div class="co-view-toggle">
            <button class="co-view-toggle__btn co-view-toggle__btn--active" id="btn-view-departments" title="Grouped by Position / Department">
              ${icon('layers', 13)} Departments
            </button>
            <button class="co-view-toggle__btn" id="btn-view-roster" title="Unified Intern Ledger">
              ${icon('clipboardList', 13)} Full Roster
            </button>
          </div>
        </div>
      </div>

      <!-- ═══ 5. Dual Workspace Body ═══ -->
      <div class="co-workspace-layout">
        <!-- Main Pane -->
        <main class="co-main-pane">
          <!-- Department Streams View -->
          <div id="co-view-departments-wrap">
            <div id="co-streams-body">
              ${renderLoadingSkeleton()}
            </div>
          </div>

          <!-- Unified Full Roster Table View -->
          <div id="co-view-roster-wrap" style="display:none;">
            <div class="co-roster-frame">
              <div style="overflow-x:auto;">
                <table class="co-roster-table">
                  <thead>
                    <tr>
                      <th style="min-width:200px;">Trainee Dossier</th>
                      <th style="width:110px;">Student ID</th>
                      <th style="min-width:160px;">Assigned Role & Dept</th>
                      <th style="min-width:150px;">Practicum Hours</th>
                      <th style="min-width:140px;">Work Schedule</th>
                      <th style="width:130px;">Appraisal State</th>
                      <th style="width:110px;text-align:right;">Actions</th>
                    </tr>
                  </thead>
                  <tbody id="co-roster-tbody">
                    ${[1, 2, 3, 4].map(() => '<tr><td colspan="7"><div class="skeleton" style="height:38px;border-radius:6px;margin:4px 0;"></div></td></tr>').join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>

        <!-- Right Side: Live Trainee Dossier Slide-Over -->
        <div class="co-dossier-backdrop" id="co-dossier-backdrop"></div>
        <aside class="co-dossier-pane" id="co-dossier-pane">
          <div class="co-dossier__header">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="badge badge--neutral" style="font-size:0.68rem;text-transform:uppercase;letter-spacing:0.04em;">Intern Dossier</span>
            </div>
            <div style="display:flex;align-items:center;gap:4px;">
              <button class="btn btn--ghost btn--sm" id="btn-co-dossier-close" title="Close Dossier" style="padding:4px 6px;">
                ${icon('x', 15)}
              </button>
            </div>
          </div>
          <div class="co-dossier__body" id="co-dossier-body">
            <!-- Populated via renderDossier() -->
          </div>
        </aside>
      </div>
    </div>
  `;

  // Element Selectors
  const actionRibbon        = container.querySelector('#co-action-ribbon');
  const ribbonPendingCount  = container.querySelector('#ribbon-pending-count');
  const btnRibbonFilter     = container.querySelector('#btn-ribbon-filter-action');
  const schedRibbon         = container.querySelector('#co-sched-ribbon');
  const ribbonSchedCount    = container.querySelector('#ribbon-sched-count');
  const btnSchedRibbonFilter = container.querySelector('#btn-sched-ribbon-filter');
  const pulseCards          = container.querySelectorAll('.co-pulse-card');

  const searchInput         = container.querySelector('#co-trainee-search-input');
  const stageFilterSelect   = container.querySelector('#co-stage-filter');
  const deptFilterSelect    = container.querySelector('#co-dept-filter');
  const sortFilterSelect    = container.querySelector('#co-sort-filter');

  const btnViewDepartments  = container.querySelector('#btn-view-departments');
  const btnViewRoster       = container.querySelector('#btn-view-roster');
  const viewDepartmentsWrap = container.querySelector('#co-view-departments-wrap');
  const viewRosterWrap      = container.querySelector('#co-view-roster-wrap');
  const streamsBody         = container.querySelector('#co-streams-body');
  const rosterTbody         = container.querySelector('#co-roster-tbody');

  const dossierPane         = container.querySelector('#co-dossier-pane');
  const dossierBackdrop     = container.querySelector('#co-dossier-backdrop');
  const dossierBody         = container.querySelector('#co-dossier-body');
  const btnDossierClose     = container.querySelector('#btn-co-dossier-close');

  // =========================================================================
  // DATA FETCHING & SYNCHRONIZATION
  // =========================================================================

  async function loadData() {
    try {
      const res = await apiGet('/company/ojt-trainees', { forceRefresh: true });
      if (res?.success && Array.isArray(res.data)) {
        rawData = res.data;
      } else {
        rawData = [];
      }
    } catch {
      rawData = [];
    }

    populateDepartmentOptions();
    updateOperationalStats();
    renderActiveView();

    // If an intern was already being inspected, re-render their dossier with fresh data
    if (selectedTraineeForDossier) {
      const allFlat = getAllTraineesFlat(rawData);
      const fresh = allFlat.find(t => String(t.id) === String(selectedTraineeForDossier.id));
      if (fresh) inspectTrainee(fresh);
      else closeDossier();
    }
  }

  // Populate department filter dropdown
  function populateDepartmentOptions() {
    const depts = new Set();
    rawData.forEach(g => {
      const deptName = g.posting?.department || g.posting?.title;
      if (deptName) depts.add(deptName);
    });

    deptFilterSelect.innerHTML = `
      <option value="all">All Departments (${depts.size})</option>
      ${Array.from(depts).map(d => `<option value="${escapeHtml(d)}" ${activeDeptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
    `;
  }

  // Calculate and update KPIs & Action Ribbon
  function updateOperationalStats() {
    const flatList = getAllTraineesFlat(rawData);
    const totalTrainees = flatList.length;
    const activePostingsCount = rawData.length;

    let pendingEvalsCount = 0;
    let hoursCompletedCount = 0;
    let pendingSchedCount = 0;

    flatList.forEach(t => {
      const isCompleted = t.required_hours > 0 && t.completed_hours >= t.required_hours;
      if (isCompleted) hoursCompletedCount++;
      if (t.evaluation?.status === 'pending') pendingEvalsCount++;
      if (t.pending_schedule_request) pendingSchedCount++;
    });

    container.querySelector('#stat-total-trainees').textContent = totalTrainees;
    container.querySelector('#stat-active-postings').textContent = activePostingsCount;
    container.querySelector('#stat-hours-completed').textContent = hoursCompletedCount;
    container.querySelector('#stat-pending-evals').textContent   = pendingEvalsCount;

    // Urgent Ribbon Visibility
    if (pendingEvalsCount > 0) {
      actionRibbon.style.display = 'flex';
      ribbonPendingCount.textContent = pendingEvalsCount;
    } else {
      actionRibbon.style.display = 'none';
    }

    if (schedRibbon) {
      if (pendingSchedCount > 0) {
        schedRibbon.style.display = 'flex';
        if (ribbonSchedCount) ribbonSchedCount.textContent = pendingSchedCount;
      } else {
        schedRibbon.style.display = 'none';
      }
    }
  }

  // Flat array extractor of all trainees with their parent posting attached
  function getAllTraineesFlat(groups) {
    const all = [];
    groups.forEach(g => {
      const p = g.posting || {};
      const trainees = Array.isArray(g.trainees) ? g.trainees : [];
      trainees.forEach(t => {
        all.push({ ...t, parentPosting: p });
      });
    });
    return all;
  }

  // =========================================================================
  // FILTERING & SORTING LOGIC
  // =========================================================================

  function getFilteredGroups() {
    const q = searchQuery.toLowerCase().trim();

    return rawData.map(group => {
      const p = group.posting || {};
      const deptName = p.department || p.title;

      // Department filter
      if (activeDeptFilter !== 'all' && deptName !== activeDeptFilter) {
        return null;
      }

      const filteredTrainees = (Array.isArray(group.trainees) ? group.trainees : []).filter(t => {
        const st = t.student || {};
        const isHoursCompleted = t.required_hours > 0 && t.completed_hours >= t.required_hours;

        // Stage filter
        if (activeStageFilter === 'schedule_requested' && !t.pending_schedule_request) return false;
        if (activeStageFilter === 'schedule_missing' && t.has_confirmed_schedule) return false;
        if (activeStageFilter === 'action_required' && t.evaluation?.status !== 'pending') return false;
        if (activeStageFilter === 'hours_completed' && !isHoursCompleted) return false;
        if (activeStageFilter === 'in_progress' && (isHoursCompleted || t.evaluation?.status === 'submitted')) return false;
        if (activeStageFilter === 'evaluated' && t.evaluation?.status !== 'submitted') return false;

        // Text search
        if (q) {
          const match = (st.name || '').toLowerCase().includes(q) ||
                        (st.program || '').toLowerCase().includes(q) ||
                        (st.student_id || '').toLowerCase().includes(q) ||
                        (st.email || '').toLowerCase().includes(q) ||
                        (p.title || '').toLowerCase().includes(q) ||
                        (p.department || '').toLowerCase().includes(q);
          if (!match) return false;
        }

        return true;
      });

      // Trainee sorting
      filteredTrainees.sort((a, b) => {
        if (activeSortBy === 'progress_desc') {
          const aPct = a.required_hours > 0 ? (a.completed_hours / a.required_hours) : 0;
          const bPct = b.required_hours > 0 ? (b.completed_hours / b.required_hours) : 0;
          return bPct - aPct;
        } else if (activeSortBy === 'name_asc') {
          return (a.student?.name || '').localeCompare(b.student?.name || '');
        } else if (activeSortBy === 'status') {
          const aScore = a.evaluation?.status === 'pending' ? 3 : (a.completed_hours >= a.required_hours ? 2 : 1);
          const bScore = b.evaluation?.status === 'pending' ? 3 : (b.completed_hours >= b.required_hours ? 2 : 1);
          return bScore - aScore;
        }
        return 0;
      });

      if (!filteredTrainees.length && (q || activeStageFilter !== 'all' || activeDeptFilter !== 'all')) {
        return null;
      }

      return {
        ...group,
        trainees: filteredTrainees
      };
    }).filter(Boolean);
  }

  function getFilteredFlatTrainees() {
    const groups = getFilteredGroups();
    return getAllTraineesFlat(groups);
  }

  // =========================================================================
  // VIEW SWITCHING & RENDERING
  // =========================================================================

  function renderActiveView() {
    if (activeViewMode === 'departments') {
      viewDepartmentsWrap.style.display = 'block';
      viewRosterWrap.style.display = 'none';
      renderDepartmentStreams();
    } else {
      viewDepartmentsWrap.style.display = 'none';
      viewRosterWrap.style.display = 'block';
      renderUnifiedRoster();
    }
  }

  function setViewMode(mode) {
    activeViewMode = mode;
    btnViewDepartments.classList.toggle('co-view-toggle__btn--active', mode === 'departments');
    btnViewRoster.classList.toggle('co-view-toggle__btn--active', mode === 'roster');
    renderActiveView();
  }

  btnViewDepartments.addEventListener('click', () => setViewMode('departments'));
  btnViewRoster.addEventListener('click', () => setViewMode('roster'));

  // 1. Render Department Streams (Grouped View)
  function renderDepartmentStreams() {
    const groups = getFilteredGroups();

    if (!groups.length) {
      streamsBody.innerHTML = renderEmptyState();
      return;
    }

    streamsBody.innerHTML = groups.map((group, gi) => {
      const p = group.posting || {};
      const trainees = Array.isArray(group.trainees) ? group.trainees : [];
      const scheduleLabel = p.schedule_type === 'half_day' ? 'Half Day Shifts' : 'Full Day Shifts';
      const filled = (p.slots_total || 0) - (p.slots_remaining || 0);
      const fillPct = p.slots_total ? Math.min(100, Math.round((filled / p.slots_total) * 100)) : 0;
      const barColor = fillPct >= 90 ? '#005930' : '#10B981';

      return `
        <div class="co-stream-card" data-group-index="${gi}">
          <!-- Stream Header -->
          <div class="co-stream-header" data-toggle-stream="${gi}">
            <div style="display:flex;align-items:center;gap:14px;flex:1;min-width:0;">
              <div style="width:42px;height:42px;border-radius:10px;background:rgba(0,89,48,0.08);color:var(--color-primary, #005930);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.9rem;flex-shrink:0;">
                ${(p.department || 'OJT').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:2px;">
                  <h3 style="font-size:0.98rem;font-weight:700;color:var(--text-primary);margin:0;">${escapeHtml(p.title || 'OJT Role')}</h3>
                  <span class="badge badge--success" style="font-size:0.68rem;padding:2px 7px;">${escapeHtml(p.status || 'Active')}</span>
                </div>
                <div style="font-size:0.75rem;color:var(--text-secondary);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span>${escapeHtml(p.department || 'Department')}</span>
                  ${p.location ? `<span>&bull; ${escapeHtml(p.location.split(',')[0])}</span>` : ''}
                  <span>&bull; ${scheduleLabel}</span>
                </div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:14px;flex-shrink:0;">
              <!-- Slots Progress Mini -->
              ${p.slots_total ? `
                <div style="display:none;align-items:center;gap:8px;min-width:130px;" class="desktop-only-slots">
                  <div style="flex:1;height:5px;background:#E8ECEF;border-radius:99px;overflow:hidden;">
                    <div style="height:100%;width:${fillPct}%;background:${barColor};"></div>
                  </div>
                  <span style="font-size:0.72rem;color:var(--text-secondary);">${filled}/${p.slots_total} slots</span>
                </div>` : ''}

              <span style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;font-weight:700;color:var(--color-primary, #005930);background:rgba(0,89,48,0.08);padding:4px 12px;border-radius:99px;">
                ${icon('users', 13)} ${trainees.length} Intern${trainees.length !== 1 ? 's' : ''}
              </span>
              <span class="stream-chevron" data-chevron="${gi}" style="color:var(--text-tertiary);transition:transform .2s;">
                ${icon('chevronDown', 16)}
              </span>
            </div>
          </div>

          <!-- Trainees Cards List -->
          <div class="co-stream-body" id="stream-trainees-${gi}">
            ${trainees.map((t) => renderTraineeRowHtml(t, p)).join('')}
          </div>
        </div>
      `;
    }).join('');

    // Toggle collapse listeners
    streamsBody.querySelectorAll('[data-toggle-stream]').forEach(header => {
      header.addEventListener('click', () => {
        const gi = header.getAttribute('data-toggle-stream');
        const bodyEl = streamsBody.querySelector(`#stream-trainees-${gi}`);
        const chevron = header.querySelector(`[data-chevron="${gi}"]`);
        if (!bodyEl) return;
        const isHidden = bodyEl.style.display === 'none';
        bodyEl.style.display = isHidden ? 'flex' : 'none';
        if (chevron) chevron.style.transform = isHidden ? 'rotate(0deg)' : 'rotate(-90deg)';
      });
    });

    attachTraineeActionListeners(streamsBody);
  }

  // 2. Render Full Roster (Flat Table View)
  function renderUnifiedRoster() {
    const list = getFilteredFlatTrainees();

    if (!list.length) {
      rosterTbody.innerHTML = `<tr><td colspan="7">${renderEmptyState()}</td></tr>`;
      return;
    }

    rosterTbody.innerHTML = list.map(t => {
      const st = t.student || {};
      const p = t.parentPosting || {};
      const init = (st.name || 'Student').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
      const isInspected = selectedTraineeForDossier?.id === t.id;

      const completed = t.completed_hours || 0;
      const required = t.required_hours || 486;
      const pct = required > 0 ? Math.min(100, Math.round((completed / required) * 100)) : 0;
      const barColor = pct >= 100 ? 'var(--color-primary, #005930)' : '#10B981';

      // Status pill
      let statusBadge = '';
      if (t.status === 'withdrawn_emergency' || (t.emergency_request?.type === 'permanent_withdrawal' && t.emergency_request?.coordinator_status === 'approved')) {
        statusBadge = `<span class="co-status-pill" style="background:#FEE2E2;color:#991B1B;border-color:rgba(239,68,68,0.3);">${icon('alertTriangle', 11)} Withdrawn (Emergency)</span>`;
      } else if (t.status === 'on_leave') {
        statusBadge = `<span class="co-status-pill" style="background:#E0F2FE;color:#0369a1;border-color:rgba(2,132,199,0.3);">${icon('shieldCheck', 11)} On Medical Leave</span>`;
      } else if (t.status === 'stoppage_requested' || t.emergency_request?.coordinator_status === 'pending') {
        statusBadge = `<span class="co-status-pill co-status-pill--action" style="background:#FEF3C7;color:#92400e;border-color:rgba(245,158,11,0.35);">${icon('clock', 11)} Emergency Notice Filed</span>`;
      } else if (t.evaluation?.status === 'submitted') {
        const scoreBadgeText = t.evaluation.overall_score != null
          ? `(<span style="display:inline-flex;align-items:center;color:#F59E0B;">${icon('star', 11)}</span> ${Number(t.evaluation.overall_score).toFixed(1)})`
          : '(Feedback)';
        statusBadge = `<span class="co-status-pill co-status-pill--done">${icon('checkCircle', 11)} Graded ${scoreBadgeText}</span>`;
      } else if (t.evaluation?.status === 'pending') {
        statusBadge = `<span class="co-status-pill co-status-pill--action">${icon('clock', 11)} Action Needed</span>`;
      } else if (completed >= required) {
        statusBadge = `<span class="co-status-pill co-status-pill--ready">${icon('checkCircle', 11)} 100% Rendered</span>`;
      } else {
        statusBadge = `<span class="co-status-pill co-status-pill--progress">In Training</span>`;
      }

      // Action button
      let actionBtn = '';
      if (t.emergency_request) {
        actionBtn = `
          <button class="btn btn--outline btn--sm btn-emergency-clearance" data-emergency-id="${t.emergency_request.id}" data-trainee-id="${t.id}" style="padding:4px 9px;font-size:0.75rem;gap:4px;color:#d97706;border-color:rgba(245,158,11,0.4);font-weight:600;">
            ${icon('checkSquare', 12)} Exit Clearance
          </button>`;
      } else if (t.evaluation?.status === 'pending') {
        actionBtn = `
          <button class="btn btn--primary btn--sm btn-trigger-eval" data-eval-id="${t.evaluation.id}" style="padding:4px 10px;font-size:0.75rem;background:#F59E0B;border-color:#F59E0B;gap:4px;">
            ${icon('star', 12)} Evaluate
          </button>`;
      } else if (t.evaluation?.status === 'submitted') {
        actionBtn = `
          <button class="btn btn--outline btn--sm btn-view-eval-scorecard" data-eval-id="${t.evaluation.id}" style="padding:4px 10px;font-size:0.75rem;gap:4px;">
            Scorecard
          </button>`;
      } else {
        actionBtn = `
          <button class="btn btn--ghost btn--sm btn-inspect-trainee" data-trainee-id="${t.id}" style="padding:4px 9px;font-size:0.75rem;">
            Dossier
          </button>`;
      }

      let scheduleSummaryHtml = '';
      if (t.has_confirmed_schedule) {
        const scheduleDaysText = Array.isArray(t.schedule_days) && t.schedule_days.length
          ? t.schedule_days.join(', ')
          : 'Scheduled';
        scheduleSummaryHtml = `
          <div style="font-size:0.75rem;color:var(--text-primary);font-weight:500;">${escapeHtml(scheduleDaysText)}</div>
          <div style="font-size:0.7rem;color:var(--text-secondary);margin-bottom:4px;">${escapeHtml(t.shift_start || '')} &ndash; ${escapeHtml(t.shift_end || '')}</div>
        `;
      } else if (t.pending_schedule_request) {
        scheduleSummaryHtml = `
          <div style="margin-bottom:4px;">
            <span class="co-status-pill" style="background:#FFFBEB;color:#B45309;border-color:rgba(245,158,11,0.35);font-size:0.68rem;padding:2px 7px;">
              ${icon('calendar', 10)} Schedule Requested
            </span>
          </div>
        `;
      } else {
        scheduleSummaryHtml = `
          <div style="margin-bottom:4px;">
            <span class="co-status-pill" style="background:#F1F5F9;color:#475569;border-color:#CBD5E1;font-size:0.68rem;padding:2px 7px;">
              ${icon('calendar', 10)} Schedule Not Set
            </span>
          </div>
        `;
      }

      const dtrBadgeHtml = renderTodayDtrBadge(t.today_dtr);

      return `
        <tr data-trainee-id="${t.id}" class="${isInspected ? 'is-active-inspected' : ''}">
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="width:34px;height:34px;border-radius:8px;background:rgba(0,89,48,0.08);color:var(--color-primary, #005930);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.75rem;flex-shrink:0;">
                ${init}
              </div>
              <div style="min-width:0;">
                <div style="font-weight:600;color:var(--text-primary);font-size:0.86rem;">${escapeHtml(st.name || 'Intern')}</div>
                <div style="font-size:0.72rem;color:var(--text-secondary);">${escapeHtml(st.program || '—')}</div>
              </div>
            </div>
          </td>
          <td><span style="font-family:monospace;font-size:0.75rem;color:var(--text-secondary);">${escapeHtml(st.student_id || '—')}</span></td>
          <td>
            <div style="font-weight:600;font-size:0.83rem;color:var(--text-primary);">${escapeHtml(p.title || 'OJT Role')}</div>
            <div style="font-size:0.72rem;color:var(--text-secondary);">${escapeHtml(p.department || '')}</div>
          </td>
          <td>
            <div class="co-hours-gauge">
              <div class="co-hours-gauge__track">
                <div class="co-hours-gauge__fill" style="width:${pct}%;background:${barColor};"></div>
              </div>
              <div class="co-hours-gauge__meta">
                <span>${completed}/${required}h</span>
                <span style="font-weight:700;">${pct}%</span>
              </div>
            </div>
          </td>
          <td>
            ${scheduleSummaryHtml}
            ${dtrBadgeHtml}
          </td>
          <td>${statusBadge}</td>
          <td style="text-align:right;" onclick="event.stopPropagation();">
            <div style="display:inline-flex;align-items:center;gap:6px;justify-content:flex-end;">
              ${(!t.has_confirmed_schedule || t.pending_schedule_request) ? `
                <button class="btn btn--sm btn-set-trainee-schedule" data-trainee-id="${t.id}" title="Set Trainee OJT Work Schedule" style="padding:4px 9px;font-size:0.74rem;gap:4px;background:${t.pending_schedule_request ? '#D97706' : '#005930'};border:1px solid ${t.pending_schedule_request ? '#D97706' : '#005930'};color:#fff;font-weight:700;">
                  ${icon('calendar', 12)} Set Schedule
                </button>
              ` : ''}
              <button class="btn btn--outline btn--sm btn-open-trainee-dtr" data-student-id="${st.id}" data-trainee-id="${t.id}" title="View Student Daily Time Record (DTR)" style="padding:4px 9px;font-size:0.75rem;gap:4px;color:var(--color-primary, #005930);border-color:rgba(0,89,48,0.28);font-weight:600;">
                ${icon('clock', 12)} DTR${((t.pending_approval_count || 0) + (t.pending_ot_count || 0)) > 0 ? `<span style="background:#FEF3C7;color:#B45309;border:1px solid #FDE68A;border-radius:99px;padding:0 5px;font-size:0.65rem;font-weight:800;">${(t.pending_approval_count || 0) + (t.pending_ot_count || 0)}</span>` : ''}
              </button>
              ${actionBtn}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    attachTraineeActionListeners(rosterTbody);
  }

  // Trainee card html generator
  function renderTraineeRowHtml(t, posting) {
    const st = t.student || {};
    const sup = t.supervisor || {};
    const init = (st.name || 'Student').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const isInspected = selectedTraineeForDossier?.id === t.id;

    const completed = t.completed_hours || 0;
    const required = t.required_hours || 486;
    const pct = required > 0 ? Math.min(100, Math.round((completed / required) * 100)) : 0;
    const barColor = pct >= 100 ? 'var(--color-primary, #005930)' : '#10B981';

    // Status pill
    let statusPill = '';
    let actionBtn = '';

    if (t.status === 'withdrawn_emergency' || (t.emergency_request?.type === 'permanent_withdrawal' && t.emergency_request?.coordinator_status === 'approved')) {
      statusPill = `<span class="co-status-pill" style="background:#FEE2E2;color:#991B1B;border-color:rgba(239,68,68,0.3);">${icon('alertTriangle', 11)} Withdrawn (Emergency)</span>`;
    } else if (t.status === 'on_leave') {
      statusPill = `<span class="co-status-pill" style="background:#E0F2FE;color:#0369a1;border-color:rgba(2,132,199,0.3);">${icon('shieldCheck', 11)} On Medical Leave</span>`;
    } else if (t.status === 'stoppage_requested' || t.emergency_request?.coordinator_status === 'pending') {
      statusPill = `<span class="co-status-pill co-status-pill--action" style="background:#FEF3C7;color:#92400e;border-color:rgba(245,158,11,0.35);">${icon('clock', 11)} Emergency Notice Filed</span>`;
    } else if (t.evaluation?.status === 'pending') {
      statusPill = `<span class="co-status-pill co-status-pill--action">${icon('clock', 11)} Action: Evaluation Requested</span>`;
    } else if (t.evaluation?.status === 'submitted') {
      const scoreLabel = t.evaluation.overall_score != null ? `${Number(t.evaluation.overall_score).toFixed(1)}/5.0` : 'Feedback Submitted';
      statusPill = `<span class="co-status-pill co-status-pill--done">${icon('checkCircle', 11)} Graded (${scoreLabel})</span>`;
    } else if (completed >= required) {
      statusPill = `<span class="co-status-pill co-status-pill--ready">${icon('checkCircle', 11)} 100% Hours Rendered</span>`;
    } else {
      statusPill = `<span class="co-status-pill co-status-pill--progress">Active Intern (${pct}%)</span>`;
    }

    if (t.emergency_request) {
      actionBtn = `
        <button class="btn btn--outline btn--sm btn-emergency-clearance" data-emergency-id="${t.emergency_request.id}" data-trainee-id="${t.id}" style="padding:4px 9px;font-size:0.75rem;gap:4px;color:#d97706;border-color:rgba(245,158,11,0.4);font-weight:600;">
          ${icon('checkSquare', 12)} Exit Clearance
        </button>`;
    } else if (t.evaluation?.status === 'pending') {
      actionBtn = `
        <button class="btn btn--primary btn--sm btn-trigger-eval" data-eval-id="${t.evaluation.id}" style="background:#F59E0B;border-color:#F59E0B;gap:4px;font-size:0.75rem;padding:4px 11px;font-weight:700;">
          ${icon('star', 12)} Complete Evaluation
        </button>`;
    } else if (t.evaluation?.status === 'submitted') {
      actionBtn = `
        <button class="btn btn--outline btn--sm btn-view-eval-scorecard" data-eval-id="${t.evaluation.id}" style="font-size:0.75rem;padding:4px 10px;">
          View Scorecard
        </button>`;
    }

    const scheduleDays = Array.isArray(t.schedule_days) && t.schedule_days.length
      ? t.schedule_days.join(', ')
      : '';

    const scheduleRowSnippet = t.has_confirmed_schedule
      ? `<span style="font-size:0.7rem;color:var(--text-tertiary);">
           ${escapeHtml(scheduleDays || 'Scheduled')} &bull; ${escapeHtml(t.shift_start || '')} - ${escapeHtml(t.shift_end || '')}
         </span>`
      : (t.pending_schedule_request
          ? `<span class="co-status-pill" style="background:#FFFBEB;color:#B45309;border-color:rgba(245,158,11,0.35);font-size:0.68rem;padding:2px 7px;">
               ${icon('calendar', 10)} Schedule Requested
             </span>`
          : `<span class="co-status-pill" style="background:#F1F5F9;color:#475569;border-color:#CBD5E1;font-size:0.68rem;padding:2px 7px;">
               ${icon('calendar', 10)} Schedule Not Set
             </span>`);

    const dtrBadgeHtml = renderTodayDtrBadge(t.today_dtr);

    return `
      <div class="co-trainee-row ${isInspected ? 'is-active-inspected' : ''}" data-trainee-id="${t.id}">
        <!-- Left: Student Info -->
        <div class="co-trainee-row__info" style="display:flex;align-items:center;gap:12px;min-width:0;flex:1.2;">
          <div class="co-trainee-row__avatar" style="width:38px;height:38px;border-radius:10px;background:rgba(0,89,48,0.08);color:var(--color-primary, #005930);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.85rem;flex-shrink:0;">
            ${init}
          </div>
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:2px;">
              <span class="co-trainee-name" style="font-weight:700;font-size:0.88rem;color:var(--text-primary);">${escapeHtml(st.name || 'Intern')}</span>
              ${statusPill}
            </div>
            <div style="font-size:0.74rem;color:var(--text-secondary);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>${escapeHtml(st.program || '—')}${st.year_level ? ` &bull; ${escapeHtml(st.year_level)}` : ''}</span>
              <span style="font-family:monospace;color:var(--text-tertiary);">ID: ${escapeHtml(st.student_id || '—')}</span>
            </div>
          </div>
        </div>

        <!-- Middle: Hours Progress & Today's Live DTR -->
        <div class="co-trainee-row__gauge" style="flex:0.95;min-width:160px;">
          <div class="co-hours-gauge">
            <div class="co-hours-gauge__track">
              <div class="co-hours-gauge__fill" style="width:${pct}%;background:${barColor};"></div>
            </div>
            <div class="co-hours-gauge__meta">
              <span>${completed} of ${required} hrs</span>
              <span style="font-weight:700;color:var(--text-primary);">${pct}%</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;">
            ${scheduleRowSnippet}
            ${dtrBadgeHtml}
          </div>
        </div>

        <!-- Coordinator badge snippet -->
        <div class="co-trainee-row__coord desktop-only-slots" style="display:none;flex-direction:column;font-size:0.72rem;color:var(--text-secondary);min-width:130px;">
          <span style="font-size:0.68rem;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);">
            OJT Coordinator${Array.isArray(t.coordinators) && t.coordinators.length > 1 ? `s (${t.coordinators.length})` : ''}
          </span>
          <span style="font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;" title="${escapeHtml((Array.isArray(t.coordinators) && t.coordinators.length ? t.coordinators.map(c => `${c.name}${c.email ? ` (${c.email})` : ''}`).join(', ') : sup.name) || 'Faculty Mentor')}">
            ${escapeHtml(sup.name || (Array.isArray(t.coordinators) && t.coordinators[0]?.name) || 'Faculty Mentor')}
          </span>
          ${(sup.email || (Array.isArray(t.coordinators) && t.coordinators[0]?.email)) ? `
            <span style="font-size:0.66rem;color:var(--text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;">
              ${escapeHtml(sup.email || t.coordinators[0]?.email)}
            </span>
          ` : ''}
        </div>

        <!-- Right: Actions -->
        <div class="co-trainee-row__actions" style="display:flex;align-items:center;gap:6px;flex-shrink:0;" onclick="event.stopPropagation();">
          ${actionBtn}
          ${(!t.has_confirmed_schedule || t.pending_schedule_request) ? `
            <button class="btn btn--sm btn-set-trainee-schedule" data-trainee-id="${t.id}" title="Set Trainee OJT Work Schedule" style="padding:4px 9px;font-size:0.74rem;gap:4px;background:${t.pending_schedule_request ? '#D97706' : '#005930'};border:1px solid ${t.pending_schedule_request ? '#D97706' : '#005930'};color:#fff;font-weight:700;">
              ${icon('calendar', 12)} Set Schedule
            </button>
          ` : ''}
          <button class="btn btn--outline btn--sm btn-open-trainee-dtr" data-student-id="${st.id}" data-trainee-id="${t.id}" title="View Student Daily Time Record (DTR)" style="padding:4px 9px;font-size:0.75rem;gap:4px;color:var(--color-primary, #005930);border-color:rgba(0,89,48,0.28);font-weight:600;">
            ${icon('clock', 13)} DTR${((t.pending_approval_count || 0) + (t.pending_ot_count || 0)) > 0 ? `<span style="background:#FEF3C7;color:#B45309;border:1px solid #FDE68A;border-radius:99px;padding:0 5px;font-size:0.65rem;font-weight:800;">${(t.pending_approval_count || 0) + (t.pending_ot_count || 0)}</span>` : ''}
          </button>
          <button class="btn btn--ghost btn--sm btn-inspect-trainee" data-trainee-id="${t.id}" title="Inspect Intern Dossier" style="padding:4px 8px;font-size:0.75rem;">
            ${icon('eye', 13)} Dossier
          </button>
          <button
            type="button"
            class="btn btn--ghost btn--sm btn-trainee-coord-chat"
            data-trainee-id="${t.id}"
            title="View Coordinator Contact Info & Message Coordinator"
            style="color:var(--color-primary, #005930);padding:4px 8px;font-size:0.75rem;"
          >
            ${icon('award', 13)} Coordinator${Array.isArray(t.coordinators) && t.coordinators.length > 1 ? ` (${t.coordinators.length})` : ''}
          </button>
          ${t.interest_id ? `
            <button
              type="button"
              class="btn btn--ghost btn--sm"
              onclick="window.openChat && window.openChat('ojt_interest_${t.interest_id}')"
              title="Message Intern"
              style="color:var(--color-primary, #005930);padding:4px 8px;font-size:0.75rem;"
            >
              ${icon('messageCircle', 13)} Intern
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function openTraineeScheduleModal(t) {
    if (!t || !t.student?.id) return;
    const p = t.parentPosting || {};
    const isStarted = t.status === 'ojt_started' || Boolean(t.has_logged_hours);
    openSetOjtScheduleModal({
      mode: 'trainee_schedule',
      studentId: t.student.id,
      studentName: t.student.name || 'Intern',
      postingTitle: p.title || 'OJT Placement',
      requiredHours: t.required_hours || 600,
      lockStartDate: isStarted && Boolean(t.ojt_start_date_raw),
      pendingScheduleRequest: t.pending_schedule_request || null,
      existingData: t,
      onSuccess: () => {
        apiCache.invalidate(['/company/ojt-trainees*', '/company/schedule-requests*']);
        loadData();
      },
    });
  }

  // Attach event listeners to trainee rows and action buttons
  function attachTraineeActionListeners(rootEl) {
    const allFlat = getAllTraineesFlat(rawData);

    // Row click -> Inspect Dossier
    rootEl.querySelectorAll('[data-trainee-id]').forEach(el => {
      el.addEventListener('click', (e) => {
        // Prevent if clicked directly on a button or link
        if (e.target.closest('button') || e.target.closest('a')) return;
        const tId = el.getAttribute('data-trainee-id');
        const target = allFlat.find(t => String(t.id) === String(tId));
        if (target) inspectTrainee(target);
      });
    });

    rootEl.querySelectorAll('.btn-inspect-trainee').forEach(btn => {
      btn.addEventListener('click', () => {
        const tId = btn.getAttribute('data-trainee-id');
        const target = allFlat.find(t => String(t.id) === String(tId));
        if (target) inspectTrainee(target);
      });
    });

    rootEl.querySelectorAll('.btn-set-trainee-schedule').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tId = btn.getAttribute('data-trainee-id');
        const target = allFlat.find(t => String(t.id) === String(tId));
        if (target) openTraineeScheduleModal(target);
      });
    });

    rootEl.querySelectorAll('.btn-trainee-coord-chat').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tId = btn.getAttribute('data-trainee-id');
        const target = allFlat.find(t => String(t.id) === String(tId));
        if (!target) return;
        const st = target.student || {};
        const sup = target.supervisor || {};
        const coords = Array.isArray(target.coordinators) && target.coordinators.length > 0
          ? target.coordinators
          : (sup.id ? [sup] : []);
        if (window.openCoordinatorSelector) {
          window.openCoordinatorSelector({
            studentName: st.name || 'Intern',
            course: st.program || '',
            coordinators: coords,
            endorsedById: target.endorsed_by || sup.id || null,
          });
        } else if (window.openCoordinatorChat) {
          window.openCoordinatorChat(target.endorsed_by || sup.id || 0);
        }
      });
    });

    // Open DTR Table Modal button
    rootEl.querySelectorAll('.btn-open-trainee-dtr').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const studentId = parseInt(btn.getAttribute('data-student-id'));
        const tId = parseInt(btn.getAttribute('data-trainee-id'));
        const target = allFlat.find(t => t.id === tId || t.student?.id === studentId);
        if (studentId) {
          openCompanyTraineeDtrModal(studentId, target);
        }
      });
    });

    // Complete evaluation button
    rootEl.querySelectorAll('.btn-trigger-eval').forEach(btn => {
      btn.addEventListener('click', () => {
        const evalId = btn.getAttribute('data-eval-id');
        if (evalId) openCompanyEvaluationModal(evalId, () => loadData());
      });
    });

    // View submitted scorecard
    rootEl.querySelectorAll('.btn-view-eval-scorecard').forEach(btn => {
      btn.addEventListener('click', () => {
        const evalId = btn.getAttribute('data-eval-id');
        if (evalId) openCompanyViewSubmittedModal(evalId);
      });
    });

    // Emergency exit clearance button
    rootEl.querySelectorAll('.btn-emergency-clearance').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tId = parseInt(btn.getAttribute('data-trainee-id'));
        const target = allFlat.find(t => t.id === tId);
        if (target && target.emergency_request) {
          openCompanyEmergencyClearanceModal(target.emergency_request, target, () => loadData());
        }
      });
    });
  }

  // =========================================================================
  // LIVE TRAINEE DOSSIER (INSPECTOR DRAWER)
  // =========================================================================

  function inspectTrainee(trainee) {
    selectedTraineeForDossier = trainee;
    dossierPane.classList.add('co-dossier-pane--visible');
    if (dossierBackdrop) dossierBackdrop.classList.add('co-dossier-backdrop--visible');

    // Highlight row
    container.querySelectorAll('.is-active-inspected').forEach(el => el.classList.remove('is-active-inspected'));
    container.querySelectorAll(`[data-trainee-id="${trainee.id}"]`).forEach(el => el.classList.add('is-active-inspected'));

    renderDossierContent(trainee);
  }

  function closeDossier() {
    selectedTraineeForDossier = null;
    dossierPane.classList.remove('co-dossier-pane--visible');
    if (dossierBackdrop) dossierBackdrop.classList.remove('co-dossier-backdrop--visible');
    container.querySelectorAll('.is-active-inspected').forEach(el => el.classList.remove('is-active-inspected'));
  }

  btnDossierClose.addEventListener('click', closeDossier);
  if (dossierBackdrop) dossierBackdrop.addEventListener('click', closeDossier);

  function renderDossierContent(t) {
    const st = t.student || {};
    const sup = t.supervisor || {};
    const coords = Array.isArray(t.coordinators) && t.coordinators.length > 0
      ? t.coordinators
      : (sup.id ? [{ ...sup, is_endorser: true }] : []);
    const p = t.parentPosting || {};
    const init = (st.name || 'Student').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const completed = t.completed_hours || 0;
    const required = t.required_hours || 486;
    const pct = required > 0 ? Math.min(100, Math.round((completed / required) * 100)) : 0;
    const barColor = pct >= 100 ? 'var(--color-primary, #005930)' : '#10B981';

    let actionSectionHtml = '';
    if (t.evaluation?.status === 'pending') {
      actionSectionHtml = `
        <div style="background:#FFFBEB;border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:14px;text-align:center;">
          <div style="color:#B45309;font-weight:700;font-size:0.85rem;margin-bottom:4px;display:flex;align-items:center;justify-content:center;gap:6px;">
            ${icon('star', 14)} Official Performance Appraisal Required
          </div>
          <p style="font-size:0.75rem;color:var(--text-secondary);margin:0 0 10px;">
            The academic coordinator has dispatched this evaluation for your review. Your ratings are essential for certifying this intern's practicum.
          </p>
          <button class="btn btn--primary btn--sm" id="btn-dossier-eval-action" style="width:100%;background:#F59E0B;border-color:#F59E0B;color:#fff;font-weight:700;font-size:0.82rem;">
            <span style="display:inline-flex;align-items:center;justify-content:center;gap:5px;">${icon('star', 13)} Complete Appraisal Now</span>
          </button>
        </div>`;
    } else if (t.evaluation?.status === 'submitted') {
      const hasNumericScore = t.evaluation.overall_score !== null && t.evaluation.overall_score !== undefined;
      actionSectionHtml = `
        <div style="background:#F0F7F4;border:1px solid rgba(0,89,48,0.25);border-radius:10px;padding:14px;text-align:center;">
          <div style="font-size:0.7rem;font-weight:700;text-transform:uppercase;color:var(--color-primary, #005930);">Official Rating Certified</div>
          ${hasNumericScore ? `
            <div style="display:flex;align-items:baseline;justify-content:center;gap:6px;margin:4px 0;">
              <span style="font-size:1.8rem;font-weight:800;color:var(--color-primary, #005930);">${Number(t.evaluation.overall_score).toFixed(1)}</span>
              <span style="font-size:0.95rem;color:var(--text-secondary);font-weight:600;">/ 5.00</span>
            </div>
          ` : `
            <div style="font-size:1rem;font-weight:800;color:var(--color-primary, #005930);margin:6px 0;">Qualitative &amp; MCQ Completed</div>
          `}
          <div style="font-size:0.74rem;color:var(--text-secondary);margin-bottom:10px;">
            Submitted on ${t.evaluation.submitted_at || '—'}
          </div>
          <button class="btn btn--outline btn--sm" id="btn-dossier-view-scorecard" style="width:100%;font-size:0.78rem;">
            View Submitted Scorecard
          </button>
        </div>`;
    } else if (completed >= required) {
      actionSectionHtml = `
        <div style="background:#F0F7F4;border:1px solid rgba(0,89,48,0.2);border-radius:10px;padding:12px;text-align:center;">
          <div style="color:var(--color-primary, #005930);font-weight:700;font-size:0.82rem;margin-bottom:2px;">
            <span style="display:inline-flex;align-items:center;justify-content:center;gap:5px;">${icon('check', 13)} 100% Practicum Hours Rendered</span>
          </div>
          <div style="font-size:0.74rem;color:var(--text-secondary);">
            Awaiting evaluation dispatch from CHMSU Academic Coordinator.
          </div>
        </div>`;
    }

    const dtr = t.today_dtr || {};
    const dtrLocBadge = dtr.location_validity === 'In Site'
      ? `<span style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:99px;font-size:0.68rem;font-weight:700;background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;">${icon('check', 11)} In Site${dtr.distance_meters != null ? ` (${dtr.distance_meters}m)` : ''}</span>`
      : (dtr.location_validity === 'Too Far'
        ? `<span style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:99px;font-size:0.68rem;font-weight:700;background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;">${icon('alertTriangle', 11)} Too Far${dtr.distance_meters != null ? ` (${dtr.distance_meters}m)` : ''}</span>`
        : '');

    dossierBody.innerHTML = `
      <!-- Hero Header -->
      <div class="co-dossier__hero">
        <div class="co-dossier__avatar">${init}</div>
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;font-size:0.96rem;color:var(--text-primary);">${escapeHtml(st.name || 'Intern')}</div>
          <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px;">
            ${escapeHtml(st.program || '—')} ${st.year_level ? `&bull; ${escapeHtml(st.year_level)}` : ''}
          </div>
          <div style="font-size:0.72rem;font-family:monospace;color:var(--text-tertiary);margin-top:1px;">
            Student ID: ${escapeHtml(st.student_id || '—')}
          </div>
        </div>
      </div>

      <!-- Action Button Box (if applicable) -->
      ${actionSectionHtml}

      ${t.emergency_request ? `
        <!-- Emergency Notice & Company Clearance Box -->
        <div class="co-dossier__box" style="background:rgba(245,158,11,0.06);border:1px solid rgba(245,158,11,0.3);border-left:4px solid #f59e0b;">
          <div class="co-dossier__box-title" style="color:#b45309;display:flex;align-items:center;justify-content:space-between;">
            <span style="display:inline-flex;align-items:center;gap:5px;">
              ${icon('alertTriangle', 13)} Emergency Notice
            </span>
            <span class="badge ${t.emergency_request.company_status === 'cleared' ? 'badge--success' : 'badge--warning'}" style="font-size:0.65rem;padding:2px 6px;">
              ${t.emergency_request.company_status === 'cleared' ? 'Exit Cleared' : 'Exit Clearance Pending'}
            </span>
          </div>
          <div style="font-size:0.75rem;color:var(--text-secondary);margin-top:4px;">
            Category: <strong>${(t.emergency_request.category || '').replace(/_/g, ' ').toUpperCase()}</strong> &bull; ${t.emergency_request.type === 'permanent_withdrawal' ? 'Permanent Stoppage' : 'Leave Notice'}
          </div>
          ${t.emergency_request.reason ? `
            <div style="font-size:0.74rem;color:var(--text-primary);margin-top:5px;font-style:italic;background:var(--bg-card);padding:6px 8px;border-radius:4px;border:1px solid #E2E8F0;">
              &ldquo;${escapeHtml(t.emergency_request.reason)}&rdquo;
            </div>
          ` : ''}
          <div style="margin-top:8px;padding-top:8px;border-top:1px dashed rgba(245,158,11,0.3);display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:0.72rem;color:var(--text-secondary);">
              Assets Returned: <strong style="display:inline-flex;align-items:center;gap:3px;">${t.emergency_request.assets_returned ? `Yes ${icon('check', 11)}` : `Pending ${icon('hourglass', 11)}`}</strong>
            </span>
            <button class="btn btn--outline btn--xs" id="btn-dossier-clearance" style="font-size:0.72rem;padding:3px 8px;color:#b45309;border-color:rgba(245,158,11,0.4);">
              ${icon('checkSquare', 11)} Exit Clearance
            </button>
          </div>
        </div>
      ` : ''}

      <!-- Practicum Progress Box -->
      <div class="co-dossier__box">
        <div class="co-dossier__box-title">${icon('checkCircle', 13)} Practicum Completion</div>
        <div class="co-hours-gauge" style="margin-bottom:6px;">
          <div class="co-hours-gauge__track" style="height:6px;">
            <div class="co-hours-gauge__fill" style="width:${pct}%;background:${barColor};"></div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-secondary);">
          <span>Completed: <strong>${completed} hrs</strong></span>
          <span>Requirement: <strong>${required} hrs</strong></span>
        </div>
      </div>

      <!-- Daily Time Record (DTR) & Attendance Box -->
      <div class="co-dossier__box" style="background:linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%);border:1px solid rgba(0,89,48,0.2);">
        <div class="co-dossier__box-title" style="display:flex;align-items:center;justify-content:space-between;">
          <span style="display:inline-flex;align-items:center;gap:5px;color:var(--color-primary, #005930);">
            ${icon('clock', 13)} Daily Time Record (DTR)
          </span>
          <span style="font-size:0.68rem;font-weight:700;color:var(--text-secondary);">
            ${dtr.total_logs_count || 0} Day${(dtr.total_logs_count || 0) === 1 ? '' : 's'} Logged
          </span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin:6px 0 8px;">
          ${renderTodayDtrBadge(dtr)}
          ${dtrLocBadge}
        </div>

        ${dtr.logged_today ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:8px 10px;font-size:0.72rem;margin-bottom:10px;">
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.65rem;text-transform:uppercase;">Morning Shift</span>
              <span style="font-weight:600;color:var(--text-primary);">${dtr.morning_in || dtr.time_in || '—'} &ndash; ${dtr.morning_out || '—'}</span>
            </div>
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.65rem;text-transform:uppercase;">Afternoon Shift</span>
              <span style="font-weight:600;color:var(--text-primary);">${dtr.afternoon_in || '—'} &ndash; ${dtr.afternoon_out || '—'}</span>
            </div>
          </div>
        ` : ''}

        <button type="button" class="btn btn--primary btn--sm" id="btn-dossier-open-dtr" style="width:100%;gap:6px;font-size:0.78rem;font-weight:600;">
          ${icon('clipboardList', 13)} View Full DTR Table
        </button>
      </div>

      <!-- Assigned Role & Position -->
      <div class="co-dossier__box">
        <div class="co-dossier__box-title">${icon('briefcase', 13)} Assigned Position</div>
        <div style="font-weight:700;font-size:0.88rem;color:var(--text-primary);">${escapeHtml(p.title || 'OJT Role')}</div>
        <div style="font-size:0.75rem;color:var(--text-secondary);margin-top:2px;">
          ${escapeHtml(p.department || 'General')} ${p.location ? `&bull; ${escapeHtml(p.location.split(',')[0])}` : ''}
        </div>
      </div>

      <!-- Work Schedule & Shift Rules -->
      <div class="co-dossier__box">
        <div class="co-dossier__box-title" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="display:inline-flex;align-items:center;gap:5px;">${icon('calendar', 13)} Work Terms &amp; Schedule</span>
          <button type="button" class="btn btn--xs ${!t.has_confirmed_schedule ? 'btn--primary' : 'btn--outline'}" id="btn-dossier-edit-schedule" style="padding:3px 9px;font-size:0.7rem;font-weight:700;gap:4px;${!t.has_confirmed_schedule ? 'background:#005930;border-color:#005930;color:#fff;' : 'color:var(--color-primary,#005930);border-color:rgba(0,89,48,0.3);'}">
            ${icon('edit', 11)} ${t.has_confirmed_schedule ? 'Edit Schedule' : 'Set Schedule'}
          </button>
        </div>
        ${t.pending_schedule_request ? `
          <div style="margin:6px 0 8px;padding:8px 10px;border-radius:8px;background:#FFFBEB;border:1px solid rgba(245,158,11,0.35);font-size:0.73rem;color:#92400E;">
            <strong>Requested by ${escapeHtml(t.pending_schedule_request.supervisor_name || 'Coordinator')}:</strong>
            ${t.pending_schedule_request.supervisor_note ? `&ldquo;${escapeHtml(t.pending_schedule_request.supervisor_note)}&rdquo;` : 'Please submit official working days and shift hours.'}
          </div>
        ` : ''}
        ${t.has_confirmed_schedule ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.75rem;">
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.68rem;text-transform:uppercase;">Working Days</span>
              <span style="font-weight:600;color:var(--text-primary);">${Array.isArray(t.schedule_days) && t.schedule_days.length ? escapeHtml(t.schedule_days.join(', ')) : '—'}</span>
            </div>
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.68rem;text-transform:uppercase;">Daily Shift</span>
              <span style="font-weight:600;color:var(--text-primary);">${escapeHtml(t.shift_start || '—')} &ndash; ${escapeHtml(t.shift_end || '—')}</span>
            </div>
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.68rem;text-transform:uppercase;">Lunch Break</span>
              <span style="color:var(--text-secondary);">${t.has_lunch_break !== false ? `${escapeHtml(t.lunch_start || '12:00')} – ${escapeHtml(t.lunch_end || '13:00')}` : 'None'}</span>
            </div>
            <div>
              <span style="color:var(--text-tertiary);display:block;font-size:0.68rem;text-transform:uppercase;">Target End Date</span>
              <span style="font-weight:600;color:var(--color-primary, #005930);">${escapeHtml(t.estimated_end_date || 'Calculated automatically')}</span>
            </div>
          </div>
        ` : `
          <div style="padding:10px 12px;border-radius:8px;background:var(--bg-elevated,#f8fafc);border:1px dashed var(--border-default,#cbd5e1);font-size:0.76rem;color:var(--text-secondary);">
            Work schedule has not been officially configured yet. Click <strong>Set Schedule</strong> above to confirm working days, shift hours, and break times.
          </div>
        `}

        ${t.ojt_instructions ? `
          <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border-light, #E2E8F0);font-size:0.74rem;color:var(--text-secondary);">
            <strong>Reporting Notes:</strong> "${escapeHtml(t.ojt_instructions)}"
          </div>` : ''}
      </div>

      <!-- Academic Coordinator(s) & Contact Info -->
      <div class="co-dossier__box">
        <div class="co-dossier__box-title" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <span style="display:inline-flex;align-items:center;gap:5px;">
            ${icon('shield', 13)} Course OJT Coordinator${coords.length > 1 ? `s (${coords.length})` : ''}
          </span>
          <span style="font-size:0.66rem;color:var(--color-primary, #005930);font-weight:700;">
            <span style="display:inline-flex;align-items:center;gap:3px;">${icon('check', 11)} Endorsed</span>
          </span>
        </div>
        ${coords.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
            ${coords.map(c => `
              <div style="padding:8px 10px;border-radius:8px;background:var(--bg-elevated, #F8FAFC);border:1px solid ${c.is_endorser ? 'rgba(0,89,48,0.35)' : 'var(--border-light, #E2E8F0)'};">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      <span style="font-weight:700;font-size:0.82rem;color:var(--text-primary);">${escapeHtml(c.name || 'Faculty Coordinator')}</span>
                      ${c.is_endorser ? `<span style="font-size:0.6rem;font-weight:700;padding:1px 5px;border-radius:99px;background:#005930;color:#fff;text-transform:uppercase;">Endorsing</span>` : ''}
                      ${c.course ? `<span style="font-size:0.62rem;font-weight:700;padding:1px 5px;border-radius:4px;background:rgba(0,89,48,0.1);color:var(--color-primary, #005930);">${escapeHtml(c.course)}</span>` : ''}
                    </div>
                    <div style="font-size:0.71rem;color:var(--text-secondary);margin-top:1px;">${escapeHtml(c.position || 'CHMSU Practicum Coordinator')}</div>
                  </div>
                  <button
                    type="button"
                    class="btn btn--outline btn--xs btn-dossier-direct-coord"
                    data-coord-id="${c.id}"
                    style="padding:3px 8px;font-size:0.7rem;color:var(--color-primary, #005930);border-color:rgba(0,89,48,0.3);flex-shrink:0;"
                    title="Message ${escapeHtml(c.name || 'Coordinator')}"
                  >
                    ${icon('messageCircle', 11)} Chat
                  </button>
                </div>
                <div style="display:flex;flex-direction:column;gap:2px;margin-top:5px;padding-top:5px;border-top:1px dashed var(--border-light, #E2E8F0);font-size:0.71rem;color:var(--text-secondary);">
                  ${c.email ? `<a href="mailto:${escapeHtml(c.email)}" style="color:var(--color-primary, #005930);text-decoration:none;display:inline-flex;align-items:center;gap:4px;word-break:break-all;">${icon('mail', 11)} ${escapeHtml(c.email)}</a>` : ''}
                  ${c.phone ? `<a href="tel:${escapeHtml(c.phone)}" style="color:var(--text-secondary);text-decoration:none;display:inline-flex;align-items:center;gap:4px;">${icon('phone', 11)} ${escapeHtml(c.phone)}</a>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div style="font-weight:700;font-size:0.85rem;color:var(--text-primary);">${escapeHtml(sup.name || 'Faculty Coordinator')}</div>
          <div style="font-size:0.74rem;color:var(--text-secondary);">${escapeHtml(sup.position || 'CHMSU Practicum Coordinator')}</div>
          ${sup.email ? `<div style="font-size:0.72rem;color:var(--text-tertiary);margin-top:2px;">${escapeHtml(sup.email)}</div>` : ''}
        `}
      </div>

      <!-- Quick Communication -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${t.interest_id ? `
          <button
            type="button"
            class="btn btn--outline btn--sm"
            id="btn-dossier-chat"
            style="flex:1;min-width:130px;gap:6px;font-size:0.78rem;"
          >
            ${icon('messageCircle', 13)} Message Intern
          </button>
        ` : ''}
        <button
          type="button"
          class="btn btn--outline btn--sm"
          id="btn-dossier-chat-coord"
          style="flex:1;min-width:145px;gap:6px;font-size:0.78rem;color:var(--color-primary, #005930);"
          title="Choose or Message University OJT Coordinator"
        >
          ${icon('award', 13)} ${coords.length > 1 ? `Choose Coordinator (${coords.length})` : 'Message Coordinator'}
        </button>
        ${st.email ? `
          <a href="mailto:${st.email}" class="btn btn--ghost btn--sm" style="gap:6px;font-size:0.78rem;" title="Send Direct Email">
            ${icon('mail', 13)}
          </a>` : ''}
      </div>
    `;

    // Dossier actions listeners
    dossierBody.querySelector('#btn-dossier-edit-schedule')?.addEventListener('click', () => {
      openTraineeScheduleModal(t);
    });

    dossierBody.querySelector('#btn-dossier-eval-action')?.addEventListener('click', () => {
      if (t.evaluation?.id) openCompanyEvaluationModal(t.evaluation.id, () => loadData());
    });

    dossierBody.querySelector('#btn-dossier-view-scorecard')?.addEventListener('click', () => {
      if (t.evaluation?.id) openCompanyViewSubmittedModal(t.evaluation.id);
    });

    dossierBody.querySelector('#btn-dossier-open-dtr')?.addEventListener('click', () => {
      if (st.id) openCompanyTraineeDtrModal(st.id, t);
    });

    dossierBody.querySelector('#btn-dossier-chat')?.addEventListener('click', () => {
      if (t.interest_id && window.openChat) window.openChat(`ojt_interest_${t.interest_id}`);
    });

    dossierBody.querySelectorAll('.btn-dossier-direct-coord').forEach(btn => {
      btn.addEventListener('click', () => {
        const coordId = parseInt(btn.getAttribute('data-coord-id'), 10);
        if (coordId && window.openCoordinatorChat) {
          window.openCoordinatorChat(coordId);
        }
      });
    });

    dossierBody.querySelector('#btn-dossier-chat-coord')?.addEventListener('click', () => {
      if (window.openCoordinatorSelector) {
        window.openCoordinatorSelector({
          studentName: st.name || 'Intern',
          course: st.program || '',
          coordinators: coords,
          endorsedById: t.endorsed_by || sup.id || null,
        });
      } else if (window.openCoordinatorChat) {
        window.openCoordinatorChat(t.endorsed_by || sup.id || 0);
      }
    });

    dossierBody.querySelector('#btn-dossier-clearance')?.addEventListener('click', () => {
      if (t.emergency_request) {
        openCompanyEmergencyClearanceModal(t.emergency_request, t, () => loadData());
      }
    });
  }

  // =========================================================================
  // CONTROLS & EVENT LISTENERS
  // =========================================================================

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderActiveView();
  });

  stageFilterSelect.addEventListener('change', (e) => {
    activeStageFilter = e.target.value;
    updatePulseActiveCard(activeStageFilter);
    renderActiveView();
  });

  deptFilterSelect.addEventListener('change', (e) => {
    activeDeptFilter = e.target.value;
    renderActiveView();
  });

  sortFilterSelect.addEventListener('change', (e) => {
    activeSortBy = e.target.value;
    renderActiveView();
  });

  // Pulse card clicking filters the view
  pulseCards.forEach(card => {
    card.addEventListener('click', () => {
      const filter = card.getAttribute('data-pulse-filter');
      if (filter === 'postings') {
        setViewMode('departments');
        stageFilterSelect.value = 'all';
        activeStageFilter = 'all';
      } else {
        stageFilterSelect.value = filter;
        activeStageFilter = filter;
      }
      updatePulseActiveCard(filter);
      renderActiveView();
    });
  });

  function updatePulseActiveCard(activeVal) {
    pulseCards.forEach(card => {
      card.classList.toggle('co-pulse-card--active', card.getAttribute('data-pulse-filter') === activeVal);
    });
  }

  // Ribbon "View Action Items" button
  btnRibbonFilter.addEventListener('click', () => {
    stageFilterSelect.value = 'action_required';
    activeStageFilter = 'action_required';
    updatePulseActiveCard('action_required');
    renderActiveView();
  });

  btnSchedRibbonFilter?.addEventListener('click', () => {
    stageFilterSelect.value = 'schedule_requested';
    activeStageFilter = 'schedule_requested';
    updatePulseActiveCard('all');
    renderActiveView();
  });

  container.querySelector('#btn-refresh-trainees').addEventListener('click', () => {
    apiCache.invalidate(['/company/ojt-trainees*']);
    loadData();
  });

  // Real-time refresh when student logs time-in / time-out or OJT status changes
  if (window.__coTraineesRefreshHandler) {
    window.removeEventListener('hireme:ojt-trainees-refresh', window.__coTraineesRefreshHandler);
  }
  window.__coTraineesRefreshHandler = () => {
    if (!document.body.contains(container)) return;
    apiCache.invalidate(['/company/ojt-trainees*']);
    loadData();
    if (window.__activeCompanyDtrModal && typeof window.__activeCompanyDtrModal.refresh === 'function') {
      window.__activeCompanyDtrModal.refresh();
    }
  };
  window.addEventListener('hireme:ojt-trainees-refresh', window.__coTraineesRefreshHandler);

  if (window.__coOpenStudentDtrHandler) {
    window.removeEventListener('hireme:open-student-dtr', window.__coOpenStudentDtrHandler);
  }
  window.__coOpenStudentDtrHandler = (e) => {
    if (!document.body.contains(container)) return;
    const studentId = parseInt(e.detail?.studentId || sessionStorage.getItem('co_open_dtr_student_id'));
    if (studentId) {
      sessionStorage.removeItem('co_open_dtr_student_id');
      const allFlat = getAllTraineesFlat(rawData);
      const target = allFlat.find(t => t.student?.id === studentId);
      openCompanyTraineeDtrModal(studentId, target);
    }
  };
  window.addEventListener('hireme:open-student-dtr', window.__coOpenStudentDtrHandler);

  if (window.__coOpenCompanyEvalHandler) {
    window.removeEventListener('hireme:open-company-eval', window.__coOpenCompanyEvalHandler);
  }
  window.__coOpenCompanyEvalHandler = (e) => {
    if (!document.body.contains(container)) return;
    const evalId = parseInt(e.detail?.evaluationId || sessionStorage.getItem('co_open_eval_id'));
    if (evalId) {
      sessionStorage.removeItem('co_open_eval_id');
      openCompanyEvaluationModal(evalId, () => loadData());
    }
  };
  window.addEventListener('hireme:open-company-eval', window.__coOpenCompanyEvalHandler);

  if (window.__coOpenCompanySchedHandler) {
    window.removeEventListener('hireme:open-company-schedule', window.__coOpenCompanySchedHandler);
  }
  window.__coOpenCompanySchedHandler = (e) => {
    if (!document.body.contains(container)) return;
    const studentId = parseInt(e.detail?.studentId || sessionStorage.getItem('co_open_schedule_student_id'));
    if (studentId) {
      sessionStorage.removeItem('co_open_schedule_student_id');
      const allFlat = getAllTraineesFlat(rawData);
      const target = allFlat.find(t => t.student?.id === studentId);
      if (target) openTraineeScheduleModal(target);
    }
  };
  window.addEventListener('hireme:open-company-schedule', window.__coOpenCompanySchedHandler);

  // =========================================================================
  // BOOTSTRAP INITIAL LOAD
  // =========================================================================
  loadData().then(() => {
    const pendingDtrStudentId = parseInt(sessionStorage.getItem('co_open_dtr_student_id'));
    if (pendingDtrStudentId) {
      sessionStorage.removeItem('co_open_dtr_student_id');
      const allFlat = getAllTraineesFlat(rawData);
      const target = allFlat.find(t => t.student?.id === pendingDtrStudentId);
      openCompanyTraineeDtrModal(pendingDtrStudentId, target);
    }
    const pendingEvalId = parseInt(sessionStorage.getItem('co_open_eval_id'));
    if (pendingEvalId) {
      sessionStorage.removeItem('co_open_eval_id');
      openCompanyEvaluationModal(pendingEvalId, () => loadData());
    }
    const pendingSchedStudentId = parseInt(sessionStorage.getItem('co_open_schedule_student_id'));
    if (pendingSchedStudentId) {
      sessionStorage.removeItem('co_open_schedule_student_id');
      const allFlat = getAllTraineesFlat(rawData);
      const target = allFlat.find(t => t.student?.id === pendingSchedStudentId);
      if (target) openTraineeScheduleModal(target);
    }
  });
}

// =========================================================================
// EVALUATION MODALS (PRESERVED & ENHANCED)
// =========================================================================

/**
 * Company Evaluation Modal: Interactive form to rate trainee, answer MCQs, and input feedback
 */
async function openCompanyEvaluationModal(evalId, onComplete) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
    z-index: 99999; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;
  backdrop.innerHTML = `
    <div class="modal modal--visible" style="max-width:740px;border-radius:14px;overflow:hidden;background:#fff;">
      <div style="padding:40px;text-align:center;">
        <div class="skeleton" style="height:28px;width:240px;margin:0 auto 14px;"></div>
        <div class="skeleton skeleton--card" style="height:240px;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  try {
    const res = await apiGet(`/company/evaluations/${evalId}`, { forceRefresh: true });
    if (!res?.success || !res.data) throw new Error('Could not load evaluation form.');

    const ev = res.data;
    const st = ev.student || {};
    const questions = ev.template?.questions || [];

    const scaleLabels = {
      1: 'Poor / Unsatisfactory',
      2: 'Fair / Needs Improvement',
      3: 'Satisfactory / Competent',
      4: 'Very Good / Exceeds Target',
      5: 'Excellent / Outstanding',
    };

    const isFinalTerm = ev.term === 'endterm';
    const appraisalLabel = ev.month_label || (ev.term === 'midterm' ? 'Midterm Appraisal' : isFinalTerm ? 'Final Appraisal (Legacy)' : 'Monthly Performance Appraisal');
    const termTitle = isFinalTerm ? `${appraisalLabel}` : `Performance Appraisal — ${appraisalLabel}`;
    const termBadge = `<span class="badge badge--success" style="font-size:0.7rem;font-weight:700;padding:2px 8px;margin-left:8px;text-transform:uppercase;">${isFinalTerm ? 'LEGACY FINAL EVALUATION' : (ev.month_label ? `${escapeHtml(ev.month_label)} APPRAISAL` : 'MONTHLY APPRAISAL')}</span>`;

    backdrop.innerHTML = `
      <div class="modal modal--visible co-eval-modal" style="max-width:780px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);max-height:90vh;display:flex;flex-direction:column;">
        <!-- Header -->
        <div class="modal__header" style="border-bottom:1px solid #E2E8F0;background:#FAFBFD;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:42px;height:42px;border-radius:10px;background:rgba(245,158,11,0.12);color:#B45309;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;">
              ${icon('star', 20)}
            </div>
            <div>
              <div style="display:flex;align-items:center;">
                <h3 class="modal__title" style="margin:0;font-size:1.15rem;font-weight:700;">${termTitle}</h3>
                ${termBadge}
              </div>
              <p style="font-size:0.8rem;color:var(--text-secondary);margin:2px 0 0;">
                Evaluating <strong>${escapeHtml(st.name || 'Intern')}</strong> &bull; ${escapeHtml(st.program || '')} &bull; ${ev.ojt?.completed_hours}/${ev.ojt?.required_hours}h completed
              </p>
            </div>
          </div>
          <button class="modal__close" id="comp-eval-close">${icon('x', 18)}</button>
        </div>

        <!-- Body -->
        <div class="modal__body" style="flex:1;overflow-y:auto;padding:24px;">
          <!-- Trainee Card Summary -->
          <div style="background:#FAFBFD;border:1px solid #E2E8F0;border-radius:8px;padding:14px 18px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div>
              <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Practicum Role</div>
              <div style="font-weight:700;font-size:0.92rem;color:var(--text-primary);">${escapeHtml(ev.posting?.title || 'OJT Intern')}</div>
            </div>
            <div>
              <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Completed Hours</div>
              <div style="font-weight:700;font-size:0.92rem;color:var(--color-primary, #005930);">${ev.ojt?.completed_hours} / ${ev.ojt?.required_hours} Hours</div>
            </div>
            <div>
              <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Training Duration</div>
              <div style="font-size:0.84rem;color:var(--text-primary);font-weight:600;">${ev.ojt?.start_date || '—'} &ndash; ${ev.ojt?.end_date || 'Present'}</div>
            </div>
          </div>

          ${ev.coordinator_notes ? `
            <div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:8px;padding:12px 16px;margin-bottom:18px;">
              <div style="font-size:0.72rem;font-weight:700;color:#92400E;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:2px;">
                Coordinator Instructions / Directives
              </div>
              <div style="font-size:0.84rem;color:#78350F;line-height:1.4;">
                ${escapeHtml(ev.coordinator_notes)}
              </div>
            </div>
          ` : ''}

          <p class="text-sm text-secondary" style="margin:0 0 20px;line-height:1.5;">
            ${escapeHtml(ev.template?.description || 'Please provide an objective appraisal of the trainee’s competencies, attendance, workplace attitude, and performance outputs during their OJT assignment.')}
          </p>

          <!-- Dynamic Questions List -->
          <form id="company-eval-form">
            ${questions.map((q, idx) => {
              return `
                <div class="eval-q-card" data-qid="${q.id}" data-type="${q.question_type}" data-required="${q.is_required ? 'true' : 'false'}" style="background:#ffffff;border:1px solid #E2E8F0;border-radius:8px;padding:16px 18px;margin-bottom:14px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                    <span style="font-size:0.72rem;font-weight:700;color:var(--color-primary, #005930);text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(q.category || 'Competency Criteria')}</span>
                    ${q.is_required ? '<span style="color:var(--color-error);font-size:0.7rem;font-weight:700;">* Required</span>' : '<span style="color:var(--text-tertiary);font-size:0.7rem;">Optional</span>'}
                  </div>
                  <div style="font-weight:600;font-size:0.9rem;color:var(--text-primary);line-height:1.4;margin-bottom:12px;">
                    ${idx + 1}. ${escapeHtml(q.question_text)}
                  </div>

                  ${q.question_type === 'rating' ? (() => {
                    const sMin = Number(q.scale_min || 1);
                    const sMax = Number(q.scale_max || 5);
                    const vals = Array.from({ length: Math.max(1, sMax - sMin + 1) }, (_, idx) => sMin + idx);
                    const isFiveStar = sMin === 1 && sMax <= 5;
                    return `
                    <div class="star-rating-control" data-qid="${q.id}" data-scale-max="${sMax}" data-is-star="${isFiveStar ? '1' : '0'}" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <div class="star-buttons-wrap" style="display:flex;gap:5px;flex-wrap:wrap;">
                        ${vals.map(num => `
                          <button type="button" class="eval-star-btn" data-val="${num}" style="width:36px;height:36px;border-radius:6px;border:1px solid #CBD5E1;background:#fff;color:${isFiveStar ? '#94A3B8' : '#334155'};font-weight:700;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:all 0.15s ease;">
                            ${isFiveStar ? icon('starEmpty', 18) : num}
                          </button>
                        `).join('')}
                      </div>
                      <span class="rating-label-display" style="font-size:0.84rem;font-weight:700;color:var(--color-primary, #005930);margin-left:8px;">
                        Select score (${sMin}–${sMax})
                      </span>
                      <input type="hidden" class="q-rating-input" name="rating_${q.id}" value="" />
                    </div>`;
                  })() : q.question_type === 'multiple_choice' ? `
                    <div class="mcq-options-control" style="display:flex;flex-direction:column;gap:8px;">
                      ${(q.options || []).map(opt => `
                        <label style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:#FAFBFD;border:1px solid #E2E8F0;border-radius:6px;cursor:pointer;font-size:0.85rem;color:var(--text-primary);">
                          <input type="radio" name="mcq_${q.id}" value="${escapeHtml(opt)}" style="width:16px;height:16px;" />
                          <span>${escapeHtml(opt)}</span>
                        </label>
                      `).join('')}
                    </div>
                  ` : `
                    <div>
                      <textarea class="form-textarea q-text-input" name="text_${q.id}" rows="3" placeholder="Enter specific observations or qualitative feedback..." style="width:100%;padding:10px 12px;border:1px solid #CBD5E1;border-radius:6px;resize:vertical;font-family:inherit;font-size:0.85rem;"></textarea>
                    </div>
                  `}
                </div>
              `;
            }).join('')}

            <!-- Overall Recommendation -->
            <div style="background:#ffffff;border:1px solid #E2E8F0;border-radius:8px;padding:16px 18px;margin-bottom:14px;">
              <label style="font-weight:700;font-size:0.86rem;color:var(--text-primary);display:block;margin-bottom:6px;">
                Overall Employment Endorsement / Recommendation
              </label>
              <select class="form-select" id="eval-recommendation-select" style="width:100%;padding:8px 12px;border:1px solid #CBD5E1;border-radius:6px;font-size:0.85rem;">
                <option value="Highly Recommended - Ready for immediate employment">Highly Recommended - Ready for immediate employment</option>
                <option value="Recommended - Would consider after graduation">Recommended - Would consider after graduation</option>
                <option value="Satisfactory - Completed requirements satisfactorily">Satisfactory - Completed requirements satisfactorily</option>
                <option value="Needs further preparation/training">Needs further preparation/training</option>
              </select>
            </div>

            <!-- General Feedback -->
            <div style="background:#ffffff;border:1px solid #E2E8F0;border-radius:8px;padding:16px 18px;margin-bottom:20px;">
              <label style="font-weight:700;font-size:0.86rem;color:var(--text-primary);display:block;margin-bottom:4px;">
                Summary Remarks & Advice for the Student
              </label>
              <textarea class="form-textarea" id="eval-general-feedback" rows="3" placeholder="Commendations, career guidance, or recommendations for the student's future..." style="width:100%;padding:10px 12px;border:1px solid #CBD5E1;border-radius:6px;resize:vertical;font-family:inherit;font-size:0.85rem;"></textarea>
            </div>

            <!-- Evaluator Signatory Details -->
            <div style="background:#FAFBFD;border:1px solid #E2E8F0;border-radius:8px;padding:16px 18px;margin-bottom:20px;">
              <h4 style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-secondary);margin:0 0 12px;">Evaluator Signatory Block</h4>
              <div class="co-eval-signatory-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div>
                  <label style="font-size:0.82rem;font-weight:600;display:block;margin-bottom:4px;">Evaluator Full Name <span style="color:var(--color-error);">*</span></label>
                  <input type="text" class="form-input" id="eval-name" placeholder="e.g. Engr. Ricardo Santos" style="width:100%;padding:8px 12px;border:1px solid #CBD5E1;border-radius:6px;" />
                </div>
                <div>
                  <label style="font-size:0.82rem;font-weight:600;display:block;margin-bottom:4px;">Designation / Title <span style="color:var(--color-error);">*</span></label>
                  <input type="text" class="form-input" id="eval-pos" placeholder="e.g. Lead Engineer / HR Director" style="width:100%;padding:8px 12px;border:1px solid #CBD5E1;border-radius:6px;" />
                </div>
              </div>
            </div>
          </form>
        </div>

        <!-- Footer -->
        <div class="modal__footer" style="display:flex;justify-content:flex-end;gap:10px;padding:14px 24px;border-top:1px solid #E2E8F0;background:#FAFBFD;flex-shrink:0;">
          <button class="btn btn--outline" id="comp-eval-cancel">Cancel</button>
          <button class="btn btn--primary" id="comp-eval-submit" style="gap:6px;">
            ${icon('checkCircle', 15)} Submit Official Appraisal
          </button>
        </div>
      </div>
    `;

    // Star / Numeric rating interactions
    backdrop.querySelectorAll('.star-rating-control').forEach(ctrl => {
      const buttons = ctrl.querySelectorAll('.eval-star-btn');
      const label = ctrl.querySelector('.rating-label-display');
      const hiddenInput = ctrl.querySelector('.q-rating-input');
      const scaleMax = Number(ctrl.dataset.scaleMax || 5);
      const isStar = ctrl.dataset.isStar !== '0';

      const paintButtons = (activeVal, isHover = false) => {
        buttons.forEach(b => {
          const bVal = parseInt(b.dataset.val, 10);
          const on = isStar ? (bVal <= activeVal) : (bVal === activeVal || (isHover && bVal <= activeVal));
          if (isStar) {
            b.style.color = on ? '#F59E0B' : '#94A3B8';
            b.innerHTML = on ? icon('star', 18) : icon('starEmpty', 18);
          } else {
            b.style.color = (bVal === activeVal) ? '#ffffff' : (on ? '#005930' : '#334155');
          }
          if (!isHover) {
            b.style.background = (isStar ? on : bVal === activeVal)
              ? (isStar ? 'rgba(245,158,11,0.08)' : '#005930')
              : '#fff';
            b.style.borderColor = (isStar ? on : bVal === activeVal)
              ? (isStar ? '#F59E0B' : '#005930')
              : '#CBD5E1';
          }
        });
      };

      buttons.forEach(btn => {
        const val = parseInt(btn.dataset.val, 10);

        btn.addEventListener('mouseenter', () => {
          paintButtons(val, true);
        });

        btn.addEventListener('mouseleave', () => {
          const current = parseInt(hiddenInput.value, 10) || 0;
          paintButtons(current, false);
        });

        btn.addEventListener('click', () => {
          hiddenInput.value = val;
          paintButtons(val, false);
          if (isStar && scaleMax === 5) {
            label.textContent = `${val}/5 - ${scaleLabels[val] || ''}`;
          } else {
            label.textContent = `${val}/${scaleMax} Selected`;
          }
        });
      });
    });

    const close = () => backdrop.remove();
    backdrop.querySelector('#comp-eval-close').addEventListener('click', close);
    backdrop.querySelector('#comp-eval-cancel').addEventListener('click', close);

    // Form Submission
    backdrop.querySelector('#comp-eval-submit').addEventListener('click', async () => {
      const evalName = backdrop.querySelector('#eval-name').value.trim();
      const evalPos  = backdrop.querySelector('#eval-pos').value.trim();
      const rec      = backdrop.querySelector('#eval-recommendation-select').value;
      const feedback = backdrop.querySelector('#eval-general-feedback').value.trim();

      if (!evalName || !evalPos) {
        alert('Please fill in both your Evaluator Name and Title.');
        return;
      }

      const answers = [];
      const cards = backdrop.querySelectorAll('.eval-q-card');
      let missingRequired = false;

      cards.forEach(card => {
        const qid = parseInt(card.dataset.qid);
        const type = card.dataset.type;
        const required = card.dataset.required === 'true';

        let rating_value = null;
        let text_value = null;

        if (type === 'rating') {
          const val = card.querySelector('.q-rating-input').value;
          if (val) rating_value = parseInt(val);
          if (required && !rating_value) missingRequired = true;
        } else if (type === 'multiple_choice') {
          const checked = card.querySelector(`input[name="mcq_${qid}"]:checked`);
          if (checked) text_value = checked.value;
          if (required && !text_value) missingRequired = true;
        } else {
          text_value = card.querySelector('.q-text-input')?.value?.trim() || null;
          if (required && !text_value) missingRequired = true;
        }

        answers.push({
          question_id: qid,
          rating_value,
          text_value,
        });
      });

      if (missingRequired) {
        alert('Please answer all required evaluation criteria before submitting.');
        return;
      }

      const submitBtn = backdrop.querySelector('#comp-eval-submit');
      submitBtn.disabled = true;
      submitBtn.innerHTML = `${icon('loader', 14)} Submitting...`;

      try {
        const payload = {
          evaluator_name: evalName,
          evaluator_position: evalPos,
          recommendation: rec,
          general_feedback: feedback,
          answers,
        };

        const result = await apiPost(`/company/evaluations/${evalId}/submit`, payload);

        if (result?.success) {
          backdrop.remove();
          apiCache.invalidate(['/company/ojt-trainees*']);
          alert('Performance evaluation submitted successfully! Thank you for supporting the trainee.');
          if (typeof onComplete === 'function') onComplete();
        } else {
          alert(result?.message || 'Failed to submit evaluation.');
          submitBtn.disabled = false;
          submitBtn.innerHTML = `${icon('checkCircle', 15)} Submit Official Appraisal`;
        }
      } catch (err) {
        alert(err.message || 'Error occurred while submitting evaluation.');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${icon('checkCircle', 15)} Submit Official Appraisal`;
      }
    });

  } catch (e) {
    alert(e.message || 'Failed to load evaluation.');
    backdrop.remove();
  }
}

/**
 * Read-only modal for company to view a previously submitted evaluation
 */
async function openCompanyViewSubmittedModal(evalId) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
    z-index: 99999; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;
  backdrop.innerHTML = `
    <div class="modal modal--visible" style="max-width:700px;border-radius:14px;overflow:hidden;background:#fff;">
      <div style="padding:40px;text-align:center;">
        <div class="skeleton" style="height:28px;width:240px;margin:0 auto 14px;"></div>
        <div class="skeleton skeleton--card" style="height:200px;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  try {
    const res = await apiGet(`/company/evaluations/${evalId}`, { forceRefresh: true });
    if (!res?.success || !res.data) throw new Error('Could not load evaluation.');

    const ev = res.data;
    const st = ev.student || {};
    const answers = ev.existing_answers || [];
    const questions = ev.template?.questions || [];

    const ansMap = {};
    answers.forEach(a => { ansMap[a.evaluation_question_id] = a; });

    const appraisalLabel = ev.month_label || (ev.term === 'midterm' ? 'Midterm Appraisal' : ev.term === 'endterm' ? 'Final Appraisal (Legacy)' : 'Monthly Appraisal');
    const termTitle = `Official Performance Scorecard — ${appraisalLabel}`;
    const termBadge = `<span class="badge badge--success" style="font-size:0.7rem;font-weight:700;padding:2px 8px;margin-left:8px;text-transform:uppercase;">${ev.month_label ? `${ev.month_label}` : 'MONTHLY APPRAISAL'}</span>`;

    backdrop.innerHTML = `
      <div class="modal modal--visible co-scorecard-modal" style="max-width:720px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);max-height:88vh;display:flex;flex-direction:column;">
        <div class="modal__header" style="border-bottom:1px solid #E2E8F0;background:#FAFBFD;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
          <div>
            <div style="display:flex;align-items:center;">
              <h3 class="modal__title" style="margin:0;font-size:1.1rem;font-weight:700;">${termTitle}</h3>
              ${termBadge}
            </div>
            <p class="text-sm text-secondary" style="margin:2px 0 0;">${escapeHtml(st.name || 'Intern')} &bull; ${escapeHtml(st.program || '')}</p>
          </div>
          <button class="modal__close" id="comp-view-close">${icon('x', 18)}</button>
        </div>
        <div class="modal__body" id="print-company-eval" style="flex:1;overflow-y:auto;padding:24px;">
          <!-- Score banner -->
          <div class="co-scorecard-banner" style="display:flex;align-items:center;justify-content:space-between;background:#FAFBFD;border:1px solid #E2E8F0;border-radius:10px;padding:16px 20px;margin-bottom:20px;">
            <div>
              <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);letter-spacing:0.04em;">Certified Overall Score</div>
              ${ev.overall_score !== null && ev.overall_score !== undefined
                ? `<div style="font-size:1.8rem;font-weight:800;color:var(--color-primary, #005930);">${Number(ev.overall_score).toFixed(1)} <span style="font-size:0.9rem;color:var(--text-secondary);">/ 5.0</span></div>`
                : `<div style="font-size:1.1rem;font-weight:800;color:var(--color-primary, #005930);margin-top:4px;">Qualitative &amp; MCQ Feedback</div>`}
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);">Evaluator Signatory</div>
              <div style="font-weight:700;font-size:0.92rem;color:var(--text-primary);">${escapeHtml(ev.evaluator_name || 'HR Supervisor')}</div>
              <div class="text-xs text-secondary">${escapeHtml(ev.evaluator_position || 'Company Representative')}</div>
            </div>
          </div>

          ${ev.recommendation ? `
            <div style="background:rgba(16,185,129,0.08);border-left:4px solid var(--color-success);border-radius:4px;padding:12px 16px;margin-bottom:20px;">
              <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--color-success);margin-bottom:2px;">Company Recommendation</div>
              <div style="font-weight:600;font-size:0.88rem;color:var(--text-primary);">${escapeHtml(ev.recommendation)}</div>
            </div>` : ''}

          <!-- Questions & answers -->
          <h4 style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-tertiary);margin:0 0 12px;">Submitted Criteria Ratings</h4>
          <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
            ${questions.map((q, idx) => {
              const ans = ansMap[q.id];
              return `
                <div style="background:#FAFBFD;border:1px solid #F1F4F9;border-radius:6px;padding:12px 14px;">
                  <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary);margin-bottom:6px;">${idx + 1}. ${escapeHtml(q.question_text)}</div>
                  ${q.question_type === 'rating' ? `
                    <div style="display:flex;align-items:center;gap:6px;font-size:0.9rem;font-weight:700;color:#F59E0B;">
                      <span style="display:inline-flex;align-items:center;">${icon('star', 15)}</span> ${ans?.rating_value ?? '—'} / ${q.scale_max || 5}
                    </div>
                  ` : `
                    <div style="font-size:0.84rem;color:var(--text-secondary);font-style:italic;">
                      "${escapeHtml(ans?.text_value || 'No response')}"
                    </div>
                  `}
                </div>
              `;
            }).join('')}
          </div>

          ${ev.general_feedback ? `
            <div style="background:#FAFBFD;border:1px solid #E2E8F0;border-radius:8px;padding:14px;margin-bottom:14px;">
              <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);margin-bottom:4px;">Supervisor Written Remarks</div>
              <div style="font-size:0.88rem;color:var(--text-primary);line-height:1.5;">"${escapeHtml(ev.general_feedback)}"</div>
            </div>` : ''}
        </div>
        <div class="modal__footer" style="display:flex;justify-content:space-between;padding:14px 24px;border-top:1px solid #E2E8F0;background:#FAFBFD;flex-shrink:0;">
          <button class="btn btn--outline" id="comp-print-eval-btn" style="gap:6px;">
            ${icon('download', 14)} Print Scorecard
          </button>
          <button class="btn btn--primary" id="comp-view-close-btn">Close</button>
        </div>
      </div>
    `;

    const close = () => backdrop.remove();
    backdrop.querySelector('#comp-view-close').addEventListener('click', close);
    backdrop.querySelector('#comp-view-close-btn').addEventListener('click', close);
    backdrop.querySelector('#comp-print-eval-btn')?.addEventListener('click', () => {
      window.print();
    });
  } catch (e) {
    alert(e.message || 'Failed to load evaluation.');
    backdrop.remove();
  }
}

/**
 * Company Emergency Exit Clearance Modal:
 * Confirms receipt of company assets/keys and records company turnover notes
 */
function openCompanyEmergencyClearanceModal(emergency, trainee, onComplete) {
  const existing = document.getElementById('company-clearance-modal-overlay');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'company-clearance-modal-overlay';
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
    z-index: 99999; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;

  const st = trainee?.student || {};
  const isCleared = emergency.company_status === 'cleared' || emergency.assets_returned;

  backdrop.innerHTML = `
    <div class="modal modal--visible co-clearance-modal" style="max-width:540px;width:100%;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div class="modal__header" style="border-bottom:1px solid #E2E8F0;background:linear-gradient(135deg, rgba(245,158,11,0.06) 0%, rgba(239,68,68,0.06) 100%);padding:18px 22px;display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:38px;height:38px;border-radius:10px;background:rgba(245,158,11,0.15);color:#d97706;display:flex;align-items:center;justify-content:center;">
            ${icon('checkSquare', 18)}
          </div>
          <div>
            <h3 style="margin:0;font-size:1.05rem;font-weight:700;color:var(--text-primary);">Host Company Exit Clearance</h3>
            <p style="margin:2px 0 0;font-size:0.78rem;color:var(--text-secondary);">${escapeHtml(st.name || 'Intern')} &bull; ${emergency.type === 'permanent_withdrawal' ? 'Permanent Stoppage' : 'Leave Notice'}</p>
          </div>
        </div>
        <button type="button" id="clearance-close-btn" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:4px;">
          ${icon('x', 18)}
        </button>
      </div>

      <form id="company-clearance-form" style="padding:20px 22px;display:flex;flex-direction:column;gap:16px;">
        <div id="clearance-error-box" style="display:none;background:#FEF2F2;border:1px solid #FCA5A5;color:#991B1B;padding:10px 14px;border-radius:8px;font-size:0.83rem;"></div>

        <!-- Emergency Statement Box -->
        <div style="background:#FFFBEB;border:1px solid rgba(245,158,11,0.3);border-left:4px solid #F59E0B;border-radius:8px;padding:12px 14px;font-size:0.82rem;line-height:1.45;">
          <strong style="color:#92400e;display:block;margin-bottom:3px;">Student Notice Statement:</strong>
          <span style="color:#78350f;">"${escapeHtml(emergency.reason || 'Medical / Emergency reasons.')}"</span>
        </div>

        <!-- Asset Return Checklist -->
        <div style="background:#FAFBFD;border:1px solid #E2E8F0;border-radius:10px;padding:14px;">
          <label style="font-weight:700;font-size:0.84rem;color:var(--text-primary);display:block;margin-bottom:8px;">Company Asset Return Verification</label>
          <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;">
            <input type="checkbox" name="assets_returned" value="1" ${isCleared ? 'checked' : ''} style="accent-color:var(--color-primary, #005930);margin-top:3px;width:16px;height:16px;">
            <span style="font-size:0.82rem;color:var(--text-primary);line-height:1.4;">
              <strong>Company Assets &amp; Items Returned</strong><br>
              <span style="color:var(--text-secondary);font-size:0.76rem;">All company IDs, building access badges/keys, project laptops, tools, and confidential materials have been surrendered and turned over.</span>
            </span>
          </label>
        </div>

        <!-- Clearance Notes / Turnover Summary -->
        <div>
          <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:6px;color:var(--text-primary);">Clearance Remarks / Turnover Notes</label>
          <textarea name="notes" class="input" rows="3" style="width:100%;resize:vertical;font-family:inherit;font-size:0.82rem;" placeholder="Add exit clearance remarks, turnover notes, or condition of returned equipment...">${escapeHtml(emergency.company_clearance_notes || '')}</textarea>
        </div>

        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:4px;">
          <button type="button" class="btn btn--outline" id="clearance-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn--primary" id="clearance-submit-btn" style="gap:6px;">
            ${icon('check', 14)} Submit Clearance
          </button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.querySelector('#clearance-close-btn').addEventListener('click', close);
  backdrop.querySelector('#clearance-cancel-btn').addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const form = backdrop.querySelector('#company-clearance-form');
  const errBox = backdrop.querySelector('#clearance-error-box');
  const submitBtn = backdrop.querySelector('#clearance-submit-btn');

  form.addEventListener('submit', async e => {
    e.preventDefault();
    errBox.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.innerHTML = `${icon('clock', 14)} Submitting…`;

    const fd = new FormData(form);
    const assetsReturned = fd.get('assets_returned') === '1';
    const notes = fd.get('notes') || '';

    try {
      const res = await apiPost(`/company/emergency-requests/${emergency.id}/clearance`, {
        assets_returned: assetsReturned,
        notes: notes,
      });

      if (res && res.success) {
        close();
        if (typeof onComplete === 'function') onComplete();
      } else {
        errBox.textContent = res?.message || 'Failed to submit clearance.';
        errBox.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${icon('check', 14)} Submit Clearance`;
      }
    } catch (err) {
      errBox.textContent = err.message || 'An error occurred while submitting clearance.';
      errBox.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${icon('check', 14)} Submit Clearance`;
    }
  });
}

/**
 * Render a compact live attendance badge for today's DTR state on a trainee row or dossier
 */
/**
 * Format meters distance into clean human-readable distance (m or km)
 */
function formatDtrDistance(meters) {
  if (meters == null || meters === '') return '';
  const m = Math.round(Number(meters));
  if (isNaN(m)) return '';
  if (m >= 1000) {
    return `${(m / 1000).toFixed(1)} km`;
  }
  return `${m}m`;
}

/**
 * Render a compact live attendance badge for today's DTR state on a trainee row or dossier
 */
function renderTodayDtrBadge(todayDtr) {
  if (!todayDtr || !todayDtr.logged_today) {
    return `
      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:600;background:#F1F5F9;color:#64748B;border:1px solid #E2E8F0;" title="No attendance logged yet today">
        <span style="width:6px;height:6px;border-radius:50%;background:#94A3B8;"></span>
        ${escapeHtml(todayDtr?.label || 'No Log Today')}
      </span>
    `;
  }

  const state = todayDtr.session_state;
  const dist = formatDtrDistance(todayDtr.distance_meters);
  const distSuffix = dist ? ` (${dist})` : '';
  const locPill = todayDtr.location_validity === 'In Site'
    ? ` • In Site${distSuffix}`
    : (todayDtr.location_validity === 'Too Far' ? ` • Too Far${distSuffix}` : '');

  if (state === 'absent') {
    return `
      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#FEF2F2;color:#DC2626;border:1px solid #FECACA;" title="Marked as unexcused absence for today">
        ${icon('x', 11)}
        ${escapeHtml(todayDtr.label || 'Absent Today')}
      </span>
    `;
  }

  if (state === 'excused') {
    return `
      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;" title="Absence excused for today">
        ${icon('shieldCheck', 11)}
        ${escapeHtml(todayDtr.label || 'Excused Today')}
      </span>
    `;
  }

  if (state === 'half_day') {
    return `
      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;" title="Half-day attendance recorded today">
        ${icon('clock', 11)}
        ${escapeHtml(todayDtr.label)}${escapeHtml(locPill)}
      </span>
    `;
  }

  if (state === 'in_morning' || state === 'in_afternoon') {
    return `
      <span style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;" title="Student is currently timed in today">
        <span style="width:6px;height:6px;border-radius:50%;background:#10B981;box-shadow:0 0 0 2px rgba(16,185,129,0.25);"></span>
        ${escapeHtml(todayDtr.label)}${escapeHtml(locPill)}
      </span>
    `;
  }

  if (state === 'morning_done') {
    return `
      <span style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#FFFBEB;color:#B45309;border:1px solid #FDE68A;" title="Morning session completed; on lunch break">
        <span style="width:6px;height:6px;border-radius:50%;background:#F59E0B;"></span>
        ${escapeHtml(todayDtr.label)}${escapeHtml(locPill)}
      </span>
    `;
  }

  return `
    <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:700;background:#F0FDF4;color:#15803D;border:1px solid #BBF7D0;" title="Attendance completed for today">
      ${icon('checkCircle', 11)}
      ${escapeHtml(todayDtr.label)}${escapeHtml(locPill)}
    </span>
  `;
}

function openOvertimeReviewModal(log, studentInfo, onComplete) {
  const existing = document.getElementById('company-overtime-review-modal');
  if (existing) existing.remove();

  const bd = document.createElement('div');
  bd.id = 'company-overtime-review-modal';
  bd.className = 'modal-backdrop modal-backdrop--visible';
  bd.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(4px);
    z-index: 100006; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;

  const regHrsVal = Number((log.regularHours > 0 ? log.regularHours : (log.hours - (log.overtimeHours || 0))) || 0);
  const regHrs = regHrsVal.toFixed(2);
  const otHrs = Number(log.overtimeHours || 0).toFixed(2);
  const isPending = (log.overtimeStatus || 'pending') === 'pending';
  const isApproved = log.overtimeStatus === 'approved';
  const isRejected = log.overtimeStatus === 'rejected';
  const canApproveByAttendance = log.canApproveOvertime !== undefined
    ? !!log.canApproveOvertime
    : ((log.approvalStatus || 'approved') === 'approved' && !log.isTimeoutIneligible);
  const isAttendanceRejected = (log.approvalStatus || 'approved') === 'rejected' && !canApproveByAttendance;
  const isAttendancePending = !canApproveByAttendance && !isAttendanceRejected;
  const remainingHours = studentInfo?.remainingHours != null ? Number(studentInfo.remainingHours) : null;
  const otHrsNum = Number(log.overtimeHours || 0);
  const cappedCreditPreview = remainingHours != null ? Math.min(otHrsNum, Math.max(0, remainingHours)) : otHrsNum;
  const isCompletionCapped = remainingHours != null && remainingHours < otHrsNum;

  bd.innerHTML = `
    <div class="modal modal--visible" style="max-width:480px;width:100%;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div class="modal__header" style="padding:16px 20px;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;justify-content:space-between;background:#FAFBFD;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="width:34px;height:34px;border-radius:8px;background:#fef3c7;color:#b45309;display:flex;align-items:center;justify-content:center;">
            ${icon('zap', 18)}
          </div>
          <div>
            <h3 style="margin:0;font-size:0.98rem;font-weight:800;color:var(--text-primary);">
              Review Overtime Request
            </h3>
            <p style="margin:0;font-size:0.74rem;color:var(--text-secondary);">
              ${escapeHtml(studentInfo.name || 'Trainee')} &bull; ${escapeHtml(log.dayLabel || log.date)}
            </p>
          </div>
        </div>
        <button type="button" id="ot-close-btn" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:6px;border-radius:6px;">
          ${icon('x', 18)}
        </button>
      </div>

      <div class="modal__body" style="padding:18px 20px;">
        <div style="padding:12px;background:rgba(245,158,11,0.08);border:1px solid #fde68a;border-radius:10px;margin-bottom:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span style="font-size:0.78rem;font-weight:700;color:#b45309;">Overtime Hours Requested</span>
            <span style="font-size:0.95rem;font-weight:800;color:#b45309;">+${otHrs} hrs</span>
          </div>
          <p style="font-size:0.74rem;color:#78350f;margin:0;line-height:1.45;">
            ${isAttendancePending
              ? `Regular shift hours (<strong>${regHrs} hrs</strong>) are still awaiting off-site/exit review. Approve regular attendance first before approving this overtime.`
              : isAttendanceRejected
              ? `Regular attendance for this shift was rejected. Overtime cannot be approved.`
              : isCompletionCapped
              ? `Trainee needs only <strong>${remainingHours.toFixed(2)} more hrs</strong> to reach 100% completion. Approving will credit <strong>+${cappedCreditPreview.toFixed(2)} hrs</strong> (capped at 100%).`
              : `Afternoon regular attendance is verified. Approving this overtime will add <strong>${otHrs} hrs</strong> directly to the trainee's total completed OJT hours.`}
          </p>
        </div>

        ${isAttendancePending && isPending ? `
          <div style="padding:10px 12px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;margin-bottom:14px;font-size:0.76rem;color:#92400E;line-height:1.45;display:flex;align-items:flex-start;gap:8px;">
            ${icon('alertTriangle', 15)}
            <span><strong>Attendance Approval Required First:</strong> Please review and approve the trainee's regular attendance proof before approving overtime. You may still decline this overtime request now.</span>
          </div>
        ` : ''}

        <div style="margin-bottom:14px;">
          <label style="display:block;font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:5px;">
            Trainee Task / Overtime Justification
          </label>
          <div style="padding:10px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;font-size:0.82rem;color:var(--text-primary);line-height:1.5;">
            ${escapeHtml(log.overtimeReason || 'No justification entered by trainee.')}
          </div>
        </div>

        <!-- Rejection reason panel (collapsible) -->
        <div id="ot-reject-box" style="display:none;margin-top:12px;padding:12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
          <label style="display:block;font-size:0.74rem;font-weight:700;color:#991B1B;margin-bottom:4px;">
            Reason for Declining Overtime *
          </label>
          <textarea id="ot-reject-reason" class="input" rows="2" placeholder="e.g. Overtime was not pre-authorized, task could wait for next regular shift..." style="width:100%;font-size:0.78rem;"></textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
            <button type="button" class="btn btn--outline btn--xs" id="ot-cancel-reject-btn">Cancel</button>
            <button type="button" class="btn btn--xs" id="ot-confirm-reject-btn" style="background:#DC2626;color:#fff;border:none;">Confirm Decline</button>
          </div>
        </div>
      </div>

      <div class="modal__footer" style="padding:14px 20px;border-top:1px solid #E2E8F0;background:#FAFBFD;display:flex;align-items:center;justify-content:flex-end;gap:10px;">
        ${isPending && !isAttendanceRejected ? `
          <button type="button" class="btn btn--outline btn--sm" id="ot-start-reject-btn" style="color:#DC2626;border-color:#FCA5A5;">
            ${icon('x', 14)} Decline OT
          </button>
          <button type="button" class="btn btn--primary btn--sm" id="ot-approve-btn" ${isAttendancePending ? 'disabled title="Approve regular attendance first"' : ''} style="background:#005930;gap:6px;${isAttendancePending ? 'opacity:0.5;cursor:not-allowed;' : ''}">
            ${icon('checkCircle', 15)} ${isAttendancePending ? 'Verify Attendance First' : `Approve +${otHrs}h OT`}
          </button>
        ` : `
          <button type="button" class="btn btn--outline btn--sm" id="ot-done-btn">Close</button>
        `}
      </div>
    </div>
  `;

  document.body.appendChild(bd);

  const close = () => bd.remove();
  bd.querySelector('#ot-close-btn')?.addEventListener('click', close);
  bd.querySelector('#ot-done-btn')?.addEventListener('click', close);
  bd.addEventListener('click', e => { if (e.target === bd) close(); });

  const approveBtn = bd.querySelector('#ot-approve-btn');
  const startRejectBtn = bd.querySelector('#ot-start-reject-btn');
  const rejectBox = bd.querySelector('#ot-reject-box');
  const cancelRejectBtn = bd.querySelector('#ot-cancel-reject-btn');
  const confirmRejectBtn = bd.querySelector('#ot-confirm-reject-btn');
  const rejectReasonInput = bd.querySelector('#ot-reject-reason');

  if (approveBtn && !isAttendancePending && !isAttendanceRejected) {
    approveBtn.addEventListener('click', async () => {
      approveBtn.disabled = true;
      approveBtn.textContent = 'Approving...';
      try {
        const res = await apiPost(`/company/ojt-trainees/attendance/${log.id}/approve-overtime`);
        if (!res?.success) throw new Error(res?.message || 'Failed to approve overtime.');
        showToast(res.message || 'Overtime approved successfully.');
        close();
        if (typeof onComplete === 'function') onComplete();
      } catch (err) {
        alert(err.message || 'Failed to approve overtime.');
        approveBtn.disabled = false;
        approveBtn.innerHTML = `${icon('checkCircle', 15)} Approve +${otHrs}h OT`;
      }
    });
  }

  if (startRejectBtn) {
    startRejectBtn.addEventListener('click', () => {
      rejectBox.style.display = 'block';
      startRejectBtn.style.display = 'none';
      if (approveBtn) approveBtn.style.display = 'none';
      rejectReasonInput?.focus();
    });
  }

  if (cancelRejectBtn) {
    cancelRejectBtn.addEventListener('click', () => {
      rejectBox.style.display = 'none';
      startRejectBtn.style.display = 'inline-flex';
      if (approveBtn) approveBtn.style.display = 'inline-flex';
    });
  }

  if (confirmRejectBtn) {
    confirmRejectBtn.addEventListener('click', async () => {
      const reason = rejectReasonInput?.value?.trim() || '';
      if (reason.length < 3) {
        alert('Please provide a reason (at least 3 characters) for declining overtime.');
        rejectReasonInput?.focus();
        return;
      }
      confirmRejectBtn.disabled = true;
      confirmRejectBtn.textContent = 'Declining...';
      try {
        const res = await apiPost(`/company/ojt-trainees/attendance/${log.id}/reject-overtime`, {
          reason,
        });
        if (!res?.success) throw new Error(res?.message || 'Failed to decline overtime.');
        showToast(res.message || 'Overtime declined.');
        close();
        if (typeof onComplete === 'function') onComplete();
      } catch (err) {
        alert(err.message || 'Failed to decline overtime.');
        confirmRejectBtn.disabled = false;
        confirmRejectBtn.textContent = 'Confirm Decline';
      }
    });
  }
}

function openAttendanceReviewModal(log, studentInfo, onComplete) {
  const existing = document.getElementById('company-attendance-review-modal');
  if (existing) existing.remove();

  const bd = document.createElement('div');
  bd.id = 'company-attendance-review-modal';
  bd.className = 'modal-backdrop modal-backdrop--visible';
  bd.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(4px);
    z-index: 100005; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;

  const isPending = (log.approvalStatus || '') === 'pending_company';
  const isRejected = (log.approvalStatus || '') === 'rejected';
  const isApproved = (log.approvalStatus || '') === 'approved';

  const otVal = Number(log.overtimeHours || 0);
  const regVal = Number((log.regularHours > 0 ? log.regularHours : (log.hours - otVal)) || 0);
  const alreadyCreditedVal = Number(log.hoursCredited || 0);
  const creditedOtVal = log.overtimeStatus === 'approved' ? otVal : 0;
  const creditedRegVal = Math.max(0, alreadyCreditedVal - creditedOtVal);
  const escrowRegToCredit = Math.max(0, regVal - creditedRegVal);

  const mIn = log.morningIn || (!log.afternoonIn && log.timeIn ? log.timeIn : '—');
  const mOut = log.morningOut || (log.autoMorningTimeout ? '12:00 (Auto)' : '—');
  const aIn = log.afternoonIn || '—';
  const aOut = log.afternoonOut || (!log.morningIn && !log.afternoonIn && log.timeOut ? log.timeOut : '—');
  const dist = log.distanceMeters != null ? `${log.distanceMeters} meters away from host training site` : 'Outside geofence zone';

  const imgUrl = log.proofImage ? storageUrl(log.proofImage) : null;
  const directUrl = log.proofImage ? directStorageUrl(log.proofImage) : null;

  bd.innerHTML = `
    <div class="modal modal--visible" style="max-width:540px;width:100%;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div class="modal__header" style="padding:16px 20px;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;justify-content:space-between;background:#FAFBFD;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="width:34px;height:34px;border-radius:8px;background:${log.isTimeoutIneligible ? '#fee2e2;color:#991b1b;' : 'rgba(217,119,6,0.12);color:#D97706;'}display:flex;align-items:center;justify-content:center;">
            ${icon(log.isTimeoutIneligible ? 'alertTriangle' : 'camera', 18)}
          </div>
          <div>
            <h3 style="margin:0;font-size:0.98rem;font-weight:800;color:var(--text-primary);">
              ${log.isTimeoutIneligible ? 'Review Unlogged Exit (Ineligible Attendance)' : (isPending ? 'Review Off-Site Attendance' : 'Off-Site Attendance Evidence')}
            </h3>
            <p style="margin:0;font-size:0.74rem;color:var(--text-secondary);">
              ${escapeHtml(studentInfo.name || 'Trainee')} &bull; ${escapeHtml(log.dayLabel || log.date)}
            </p>
          </div>
        </div>
        <button type="button" id="arm-close-btn" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:6px;border-radius:6px;">
          ${icon('x', 18)}
        </button>
      </div>

      <div class="modal__body" style="padding:18px 20px;max-height:75vh;overflow-y:auto;">
        <!-- Status Banner -->
        ${log.isTimeoutIneligible && isPending ? `
          <div style="padding:10px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;margin-bottom:14px;font-size:0.78rem;color:#991B1B;line-height:1.5;">
            <strong>Unlogged Exit Detected:</strong> The trainee did not time out for a session.
            ${creditedRegVal > 0
              ? `<strong>${creditedRegVal.toFixed(2)} regular hrs</strong> from their verified on-site session are already credited; <strong>${escrowRegToCredit.toFixed(2)} regular hrs</strong> from the unlogged exit are held in escrow as ineligible.`
              : `Regular shift hours (<strong>${escrowRegToCredit.toFixed(2)} hrs</strong>) are currently <strong>held in escrow as ineligible</strong>.`}
            Review and click <strong>Approve &amp; Credit ${escrowRegToCredit.toFixed(2)}h</strong> if their departure was legitimate, or <strong>Reject</strong> to keep those unlogged hours permanently ineligible.
            ${otVal > 0 ? `<div style="margin-top:4px;"><strong>Note:</strong> The <strong>+${otVal.toFixed(2)} hrs</strong> overtime claim is reviewed separately via <em>Review OT</em>.</div>` : ''}
          </div>
        ` : isPending ? `
          <div style="padding:10px 14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;margin-bottom:14px;font-size:0.78rem;color:#B45309;line-height:1.5;">
            <strong>Awaiting Your Decision:</strong> The student logged attendance outside the host training site perimeter (${escapeHtml(dist)}).
            ${creditedRegVal > 0
              ? `<strong>${creditedRegVal.toFixed(2)} hrs</strong> from an earlier verified session are already credited; <strong>${escrowRegToCredit.toFixed(2)} regular hrs</strong> remain in escrow.`
              : `Regular shift hours (<strong>${escrowRegToCredit.toFixed(2)} hrs</strong>) are currently <strong>held in escrow</strong> and will count toward OJT completion only if you approve.`}
            ${otVal > 0 ? `<div style="margin-top:4px;"><strong>Note:</strong> The <strong>+${otVal.toFixed(2)} hrs</strong> overtime claim is reviewed separately via <em>Review OT</em> and will not be approved by this action.</div>` : ''}
          </div>
        ` : isApproved ? `
          <div style="padding:10px 14px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;margin-bottom:14px;font-size:0.78rem;color:#047857;display:flex;align-items:center;gap:8px;">
            ${icon('checkCircle', 16)}
            <div>
              <strong>Approved:</strong> Regular attendance has been approved (<strong>${regVal.toFixed(2)} regular hrs</strong>${otVal > 0 && log.overtimeStatus === 'approved' ? ` + ${otVal.toFixed(2)} hrs OT` : ''}).
              ${log.approvedAt ? `<div style="font-size:0.7rem;color:#065F46;margin-top:2px;">Approved on ${escapeHtml(log.approvedAt)}</div>` : ''}
            </div>
          </div>
        ` : `
          <div style="padding:10px 14px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;margin-bottom:14px;font-size:0.78rem;color:#B91C1C;">
            <strong>Rejected:</strong> This off-site attendance record was rejected.${alreadyCreditedVal > 0 ? ` (${alreadyCreditedVal.toFixed(2)} verified morning hrs remain credited.)` : ' Hours were not credited.'}
            ${log.rejectionReason ? `<div style="margin-top:4px;font-weight:600;">Reason: ${escapeHtml(log.rejectionReason)}</div>` : ''}
          </div>
        `}

        <!-- Shift & Log Info -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px 12px;background:#F8FAFC;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:14px;">
          <div>
            <div style="font-size:0.68rem;color:var(--text-tertiary);text-transform:uppercase;font-weight:700;">Morning</div>
            <div style="font-size:0.8rem;font-weight:600;color:var(--text-primary);margin-top:2px;">In: ${escapeHtml(mIn)} &bull; Out: ${escapeHtml(mOut)}</div>
          </div>
          <div>
            <div style="font-size:0.68rem;color:var(--text-tertiary);text-transform:uppercase;font-weight:700;">Afternoon</div>
            <div style="font-size:0.8rem;font-weight:600;color:var(--text-primary);margin-top:2px;">In: ${escapeHtml(aIn)} &bull; Out: ${escapeHtml(aOut)}</div>
          </div>
          <div style="grid-column:span 2;border-top:1px dashed #E2E8F0;padding-top:6px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.74rem;color:var(--text-secondary);">Regular Shift Hours:</span>
            <span style="font-size:0.86rem;font-weight:800;color:var(--color-primary,#005930);">${regVal.toFixed(2)} hrs</span>
          </div>
          ${otVal > 0 ? `
            <div style="grid-column:span 2;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:0.74rem;color:var(--text-secondary);">Overtime (Separate Review):</span>
              <span style="font-size:0.78rem;font-weight:700;color:${log.overtimeStatus === 'approved' ? '#166534' : (log.overtimeStatus === 'rejected' ? '#DC2626' : '#B45309')};">+${otVal.toFixed(2)} hrs (${log.overtimeStatus === 'approved' ? 'Approved' : (log.overtimeStatus === 'rejected' ? 'Declined' : 'Pending OT Review')})</span>
            </div>
          ` : ''}
          <div style="grid-column:span 2;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.74rem;color:var(--text-secondary);">Distance:</span>
            <span style="font-size:0.76rem;font-weight:700;color:#D97706;">${escapeHtml(dist)}</span>
          </div>
        </div>

        <!-- Explanation & Photo -->
        <div style="margin-bottom:14px;">
          <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:5px;">Assignment Explanation</div>
          <div style="padding:10px 12px;background:#fff;border:1px solid #E2E8F0;border-radius:8px;font-size:0.82rem;color:var(--text-primary);line-height:1.5;">
            ${escapeHtml(log.outOfRangeReason || 'No written explanation provided.')}
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:6px;">Live Camera Photo Proof</div>
          ${imgUrl ? `
            <div class="js-proof-box" style="text-align:center;background:#0F172A;border-radius:8px;padding:8px;overflow:hidden;min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;">
              <a href="${escapeHtml(imgUrl)}" target="_blank" title="Click to view full size" class="js-proof-link" style="display:block;width:100%;">
                <img src="${escapeHtml(imgUrl)}" alt="Live Proof" class="js-proof-img" data-direct="${escapeHtml(directUrl || '')}" style="max-width:100%;max-height:280px;border-radius:6px;object-fit:contain;display:block;margin:0 auto;" />
              </a>
              <div class="js-proof-fallback" style="display:none;padding:14px;color:#CBD5E1;font-size:0.75rem;flex-direction:column;align-items:center;gap:8px;">
                <span style="color:#FCA5A5;font-weight:600;">Image proof preview unavailable</span>
                ${directUrl ? `<a href="${escapeHtml(directUrl)}" target="_blank" style="color:#60A5FA;text-decoration:underline;font-size:0.72rem;">Open full image directly ↗</a>` : ''}
              </div>
              <div class="js-proof-caption" style="font-size:0.68rem;color:#94A3B8;margin-top:6px;">Click photo to open full resolution</div>
            </div>
          ` : `
            <div style="padding:20px;text-align:center;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px;color:var(--text-tertiary);font-size:0.78rem;">
              No image proof attached.
            </div>
          `}
        </div>

        <!-- Rejection reason input container (hidden until Reject is clicked) -->
        ${isPending ? `
          <div id="arm-reject-box" style="display:none;margin-top:14px;padding:12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
            <label style="display:block;font-size:0.74rem;font-weight:700;color:#991B1B;margin-bottom:4px;">
              Reason for Rejection *
            </label>
            <textarea id="arm-reject-reason" class="input" rows="2" placeholder="e.g., Unofficial errand, incorrect location, unclear task..." style="width:100%;font-size:0.78rem;"></textarea>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
              <button type="button" class="btn btn--outline btn--xs" id="arm-cancel-reject-btn">Cancel</button>
              <button type="button" class="btn btn--xs" id="arm-confirm-reject-btn" style="background:#DC2626;color:#fff;border:none;">Confirm Rejection</button>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="modal__footer" style="padding:14px 20px;border-top:1px solid #E2E8F0;background:#FAFBFD;display:flex;align-items:center;justify-content:flex-end;gap:10px;">
        ${isPending ? `
          <button type="button" class="btn btn--outline btn--sm" id="arm-start-reject-btn" style="color:#DC2626;border-color:#FCA5A5;">
            ${icon('x', 14)} Reject
          </button>
          <button type="button" class="btn btn--primary btn--sm" id="arm-approve-btn" style="background:var(--color-primary,#005930);gap:6px;">
            ${icon('checkCircle', 15)} Approve &amp; Credit ${escrowRegToCredit.toFixed(2)}h
          </button>
        ` : `
          <button type="button" class="btn btn--outline btn--sm" id="arm-done-btn">Close</button>
        `}
      </div>
    </div>
  `;

  document.body.appendChild(bd);

  const proofImg = bd.querySelector('.js-proof-img');
  if (proofImg) {
    proofImg.addEventListener('error', function() {
      const direct = this.dataset.direct;
      if (direct && !this.dataset.retried && this.src !== direct) {
        this.dataset.retried = '1';
        this.src = direct;
        const link = this.closest('.js-proof-box')?.querySelector('.js-proof-link');
        if (link) link.href = direct;
      } else {
        this.style.display = 'none';
        const box = this.closest('.js-proof-box');
        if (box) {
          const fb = box.querySelector('.js-proof-fallback');
          if (fb) fb.style.display = 'flex';
          const caption = box.querySelector('.js-proof-caption');
          if (caption) caption.style.display = 'none';
        }
      }
    });
  }

  const closeReviewModal = () => bd.remove();
  bd.querySelector('#arm-close-btn')?.addEventListener('click', closeReviewModal);
  bd.querySelector('#arm-done-btn')?.addEventListener('click', closeReviewModal);
  bd.addEventListener('click', e => { if (e.target === bd) closeReviewModal(); });

  if (isPending) {
    const startRejectBtn = bd.querySelector('#arm-start-reject-btn');
    const rejectBox = bd.querySelector('#arm-reject-box');
    const cancelRejectBtn = bd.querySelector('#arm-cancel-reject-btn');
    const confirmRejectBtn = bd.querySelector('#arm-confirm-reject-btn');
    const approveBtn = bd.querySelector('#arm-approve-btn');
    const rejectInput = bd.querySelector('#arm-reject-reason');

    startRejectBtn?.addEventListener('click', () => {
      rejectBox.style.display = 'block';
      rejectInput?.focus();
    });

    cancelRejectBtn?.addEventListener('click', () => {
      rejectBox.style.display = 'none';
      if (rejectInput) rejectInput.value = '';
    });

    confirmRejectBtn?.addEventListener('click', async () => {
      const reason = rejectInput?.value?.trim();
      if (!reason) {
        alert('Please specify a rejection reason.');
        rejectInput?.focus();
        return;
      }
      confirmRejectBtn.disabled = true;
      confirmRejectBtn.textContent = 'Rejecting...';
      try {
        const res = await apiPost(`/company/ojt-trainees/attendance/${log.id}/reject`, { reason });
        if (!res?.success) throw new Error(res?.message || 'Failed to reject attendance.');
        closeReviewModal();
        if (typeof onComplete === 'function') onComplete();
      } catch (err) {
        alert(err.message || 'Error rejecting attendance.');
        confirmRejectBtn.disabled = false;
        confirmRejectBtn.textContent = 'Confirm Rejection';
      }
    });

    approveBtn?.addEventListener('click', async () => {
      const hrsToCredit = escrowRegToCredit.toFixed(2);
      if (!confirm(`Are you sure you want to approve regular attendance and credit ${hrsToCredit} regular hours to ${studentInfo.name || 'the student'}?`)) {
        return;
      }
      approveBtn.disabled = true;
      approveBtn.innerHTML = `${icon('checkCircle', 15)} Approving...`;
      try {
        const res = await apiPost(`/company/ojt-trainees/attendance/${log.id}/approve`);
        if (!res?.success) throw new Error(res?.message || 'Failed to approve attendance.');
        closeReviewModal();
        if (typeof onComplete === 'function') onComplete();
      } catch (err) {
        alert(err.message || 'Error approving attendance.');
        approveBtn.disabled = false;
        approveBtn.innerHTML = `${icon('checkCircle', 15)} Approve &amp; Credit Hours`;
      }
    });
  }
}

/**
 * Company Trainee Daily Time Record (DTR) Modal — Redesigned Professional Table View
 * Clean Philippine Standard Form 48 / Corporate DTR format with paired Morning & Afternoon sessions
 */
async function openCompanyTraineeDtrModal(studentId, traineeFallback = null) {
  const existing = document.getElementById('company-trainee-dtr-modal-overlay');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'company-trainee-dtr-modal-overlay';
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px);
    z-index: 99999; display: flex; align-items: center; justify-content: center;
    padding: 16px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;

  backdrop.innerHTML = `
    <div class="modal modal--visible co-dtr-modal" style="max-width:1140px;width:95vw;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div style="padding:48px 32px;text-align:center;">
        <div class="skeleton" style="height:32px;width:340px;margin:0 auto 16px;border-radius:8px;"></div>
        <div class="skeleton" style="height:76px;width:100%;margin-bottom:16px;border-radius:12px;"></div>
        <div class="skeleton skeleton--card" style="height:280px;border-radius:12px;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  let logsData = [];
  let studentInfo = traineeFallback?.student || {};
  let summaryInfo = {};
  let searchFilter = '';
  let validityFilter = 'all';
  let selectedLogIds = new Set();

  const isAttendancePendingLog = (log) =>
    log?.status !== 'absent' &&
    log?.status !== 'excused' &&
    ((log?.approvalStatus || '') === 'pending_company' || !!log?.isTimeoutIneligible);

  const isOvertimePendingLog = (log) =>
    log?.status !== 'absent' &&
    log?.status !== 'excused' &&
    Number(log?.overtimeHours || 0) > 0 &&
    (log?.overtimeStatus || '') === 'pending';

  const isLogBatchSelectable = (log) => isAttendancePendingLog(log) || isOvertimePendingLog(log);

  const close = () => {
    if (window.__activeCompanyDtrModal?.studentId === studentId) {
      window.__activeCompanyDtrModal = null;
    }
    backdrop.remove();
  };

  async function fetchAndRenderDtr() {
    try {
      const res = await apiGet(`/company/ojt-trainees/${studentId}/logs`, { forceRefresh: true });
      if (!res?.success) throw new Error(res?.message || 'Unable to load student DTR logs.');

      logsData = Array.isArray(res.data) ? res.data : [];
      const selectableIds = new Set(logsData.filter(isLogBatchSelectable).map(l => Number(l.id)));
      selectedLogIds = new Set(Array.from(selectedLogIds).filter(id => selectableIds.has(id)));
      studentInfo = res.student || studentInfo;
      summaryInfo = res.summary || {};
      const reqHrs = Number(summaryInfo.requiredHours ?? 600);
      const compHrs = Number(summaryInfo.completedHours ?? 0);
      studentInfo = { ...studentInfo, remainingHours: Math.max(0, reqHrs - compHrs) };

      renderModalShell();
    } catch (err) {
      backdrop.innerHTML = `
        <div class="modal modal--visible" style="max-width:480px;width:100%;border-radius:16px;overflow:hidden;background:#fff;padding:32px 28px;text-align:center;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
          <div style="width:52px;height:52px;border-radius:50%;background:#FEE2E2;color:#DC2626;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;">
            ${icon('alertTriangle', 26)}
          </div>
          <h3 style="margin:0 0 6px;font-size:1.1rem;font-weight:800;color:var(--text-primary);">Could Not Load DTR</h3>
          <p style="margin:0 0 20px;font-size:0.84rem;color:var(--text-secondary);line-height:1.5;">${escapeHtml(err.message || 'Failed to fetch attendance time records.')}</p>
          <button type="button" class="btn btn--outline" id="dtr-err-close-btn" style="min-width:110px;">Close</button>
        </div>
      `;
      backdrop.querySelector('#dtr-err-close-btn')?.addEventListener('click', close);
    }
  }

  function getFilteredLogs() {
    const q = searchFilter.toLowerCase().trim();
    return logsData.filter(log => {
      if (validityFilter === 'in_site' && log.locationValidity !== 'In Site') return false;
      if (validityFilter === 'too_far' && log.locationValidity !== 'Too Far') return false;
      if (validityFilter === 'absent' && log.status !== 'absent') return false;
      if (validityFilter === 'no_gps' && (log.locationValidity === 'In Site' || log.locationValidity === 'Too Far' || log.status === 'absent')) return false;
      if (validityFilter === 'pending' && log.approvalStatus !== 'pending_company') return false;
      if (validityFilter === 'pending_ot' && (log.overtimeStatus !== 'pending' || !(Number(log.overtimeHours) > 0))) return false;
      if (validityFilter === 'unlogged_exit' && !log.isTimeoutIneligible) return false;

      if (q) {
        const hay = `${log.dayLabel || ''} ${log.date || ''} ${log.rawDate || ''} ${log.locationValidity || ''} ${log.siteLocation || ''} ${log.outOfRangeReason || ''} ${log.status || ''} ${log.hours || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderLocationCell(log) {
    if (log.status === 'absent') {
      return `<div class="co-dtr-muted-loc"><span class="co-dtr-muted-dot"></span> No Attendance</div>`;
    }
    if (log.status === 'excused') {
      return `<div class="co-dtr-excused-loc" title="${escapeHtml(log.outOfRangeReason || 'Absence Excused')}">${icon('shieldCheck', 12)} <span>${escapeHtml(log.outOfRangeReason || 'Absence Excused')}</span></div>`;
    }

    const val = log.locationValidity;
    const dist = formatDtrDistance(log.distanceMeters);
    let badgeHtml = '';

    if (log.hasGeofenceExemption) {
      badgeHtml = `
        <span class="co-dtr-loc-pill co-dtr-loc-pill--exemption" title="Punch outside geofence perimeter with exemption proof">
          ${icon('camera', 11)} Off-Site${dist ? ` (${dist})` : ''}
        </span>`;
    } else if (val === 'In Site') {
      badgeHtml = `
        <span class="co-dtr-loc-pill co-dtr-loc-pill--in-site" title="Validated within host company geofence (50m perimeter)">
          ${icon('check', 11)} In Site${dist ? ` (${dist})` : ''}
        </span>`;
    } else if (val === 'Too Far') {
      badgeHtml = `
        <span class="co-dtr-loc-pill co-dtr-loc-pill--too-far" title="Student logged punch outside geofence perimeter">
          ${icon('alertTriangle', 11)} Too Far${dist ? ` (${dist})` : ''}
        </span>`;
    } else {
      badgeHtml = `
        <span class="co-dtr-loc-pill co-dtr-loc-pill--no-gps" title="No GPS coordinates captured">
          No GPS
        </span>`;
    }

    // Short location display (truncate cleanly, full in tooltip)
    let locText = '';
    if (log.siteLocation) {
      const rawLoc = log.siteLocation.trim();
      const parts = rawLoc.split(',').map(s => s.trim()).filter(Boolean);
      const shortName = parts.length > 2 ? `${parts[0]}, ${parts[1]}` : rawLoc;
      locText = `<div class="co-dtr-loc-name" title="${escapeHtml(rawLoc)}">${escapeHtml(shortName)}</div>`;
    }

    // Coordinates micro-pill
    let coordsHtml = '';
    const inCoords = (log.inLat != null && log.inLon != null)
      ? `In: ${Number(log.inLat).toFixed(4)}, ${Number(log.inLon).toFixed(4)}`
      : '';
    const outCoords = (log.outLat != null && log.outLon != null)
      ? `Out: ${Number(log.outLat).toFixed(4)}, ${Number(log.outLon).toFixed(4)}`
      : '';
    const coordsTooltip = [inCoords, outCoords].filter(Boolean).join(' · ');

    if (coordsTooltip) {
      coordsHtml = `
        <div class="co-dtr-coords-pill" title="Punch Coordinates: ${escapeHtml(coordsTooltip)}">
          ${icon('mapPin', 9)} <span>${escapeHtml(inCoords || outCoords)}</span>
        </div>
      `;
    }

    return `
      <div class="co-dtr-loc-cell">
        <div class="co-dtr-loc-cell__top">
          ${badgeHtml}
          ${coordsHtml}
        </div>
        ${locText}
      </div>
    `;
  }

  function renderStatusBadge(log) {
    if (log.isTimeoutIneligible) {
      return `<span class="co-dtr-status-badge" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;" title="${escapeHtml(log.timeoutIneligibleReason || 'Unlogged Exit: Ineligible (0.00 hrs) pending supervisor review')}">
        ${icon('alertTriangle', 11)} Unlogged Exit
      </span>`;
    }

    const isPending = (log.approvalStatus || '') === 'pending_company';
    const isRejected = (log.approvalStatus || '') === 'rejected';
    const isApprovedExemption = (log.approvalStatus || '') === 'approved' && log.hasGeofenceExemption;

    if (isPending) {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--pending" title="Punch outside geofence perimeter. Awaiting supervisor review.">
        ${icon('alertTriangle', 11)} Pending Review
      </span>`;
    }
    if (isRejected) {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--rejected" title="${escapeHtml(log.rejectionReason || 'Rejected by supervisor')}">
        ${icon('x', 11)} Rejected
      </span>`;
    }
    if (isApprovedExemption) {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--approved" title="Exemption approved by company">
        ${icon('checkCircle', 11)} Approved (Off-site)
      </span>`;
    }

    const st = (log.status || '').toLowerCase();
    if (st === 'absent') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--absent">
        ${icon('x', 11)} Absent
      </span>`;
    }
    if (st === 'half_day_am') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--info">
        Half Day (AM)
      </span>`;
    }
    if (st === 'half_day_pm') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--info">
        Half Day (PM)
      </span>`;
    }
    if (st === 'excused') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--excused" title="${escapeHtml(log.outOfRangeReason || 'Absence excused')}">
        ${icon('shieldCheck', 11)} Excused
      </span>`;
    }

    const isOngoing = (log.morningIn && !log.morningOut && !log.afternoonIn) || (log.afternoonIn && !log.afternoonOut) || (log.timeIn && !log.timeOut);

    if (isOngoing) {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--live">
        <span class="co-dtr-live-pulse-dot"></span> In Session
      </span>`;
    }
    if (st === 'valid' || log.locationValidity === 'In Site') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--valid">
        ${icon('checkCircle', 11)} Valid
      </span>`;
    }
    if (st === 'too far' || log.locationValidity === 'Too Far') {
      return `<span class="co-dtr-status-badge co-dtr-status-badge--out-of-range">
        ${icon('alertTriangle', 11)} Out of Range
      </span>`;
    }
    return `<span class="co-dtr-status-badge co-dtr-status-badge--neutral">${escapeHtml(log.status || 'Logged')}</span>`;
  }

  function renderTableRowsHtml(rows) {
    if (!rows.length) {
      const isFiltered = (searchFilter.trim() !== '' || validityFilter !== 'all');
      return `
        <tr>
          <td colspan="10" class="co-dtr-empty-state">
            <div class="co-dtr-empty-icon">
              ${icon('calendar', 22)}
            </div>
            <div class="co-dtr-empty-title">${isFiltered ? 'No records match your filter criteria' : 'No DTR attendance records found'}</div>
            <div class="co-dtr-empty-desc">${isFiltered ? 'Try clearing your search query or switching location filters.' : 'Time-in and time-out entries will appear here automatically when the trainee logs attendance.'}</div>
            ${isFiltered ? `
              <button type="button" class="btn btn--outline btn--xs" id="dtr-empty-reset-btn" style="gap:4px;margin-top:4px;">
                ${icon('refreshCw', 11)} Reset Filters
              </button>
            ` : ''}
          </td>
        </tr>
      `;
    }

    const todayStr = new Date().toISOString().slice(0, 10);

    return rows.map(log => {
      const isAbsent = log.status === 'absent';
      const isExcused = log.status === 'excused';
      const isHalfDayAm = log.status === 'half_day_am';
      const isHalfDayPm = log.status === 'half_day_pm';
      const isToday = (log.rawDate === todayStr);

      const mIn = isAbsent || isExcused || isHalfDayPm ? null : (log.morningIn || (!log.afternoonIn && log.timeIn ? log.timeIn : null));
      const mOut = isAbsent || isExcused || isHalfDayPm ? null : (log.morningOut || null);
      const aIn = isAbsent || isExcused || isHalfDayAm ? null : (log.afternoonIn || null);
      const aOut = isAbsent || isExcused || isHalfDayAm ? null : (log.afternoonOut || (!log.morningIn && !log.afternoonIn && log.timeOut ? log.timeOut : null));

      const mInHtml = mIn
        ? `<span class="co-dtr-time">${escapeHtml(mIn)}</span>`
        : `<span class="co-dtr-time-empty">&mdash;</span>`;

      const mOutHtml = mOut
        ? `<div class="co-dtr-time-wrap">
             <span class="co-dtr-time">${escapeHtml(mOut)}</span>
             ${log.autoMorningTimeout ? `<span class="co-dtr-auto-tag" title="Automatically closed at lunch break">Auto 12:00</span>` : ''}
           </div>`
        : (mIn && !aIn
          ? `<span class="co-dtr-active-chip"><span class="co-dtr-live-pulse-dot"></span> Active (AM)</span>`
          : `<span class="co-dtr-time-empty">&mdash;</span>`);

      const aInHtml = aIn
        ? `<span class="co-dtr-time">${escapeHtml(aIn)}</span>`
        : `<span class="co-dtr-time-empty">&mdash;</span>`;

      const aOutHtml = aOut
        ? `<div class="co-dtr-time-wrap">
             <span class="co-dtr-time">${escapeHtml(aOut)}</span>
             ${log.autoAfternoonTimeout ? `<span class="co-dtr-auto-tag" title="Automatically closed at scheduled shift end">Auto ${escapeHtml(aOut)}</span>` : ''}
             ${log.overtimeHours > 0 ? `
               <span class="co-dtr-auto-tag" style="margin-top:2px;background:${log.overtimeStatus === 'approved' ? '#dcfce7;color:#166534;border:1px solid #bbf7d0;' : (log.overtimeStatus === 'rejected' ? '#fee2e2;color:#991b1b;border:1px solid #fca5a5;' : '#fef3c7;color:#b45309;border:1px solid #fde68a;')}" title="OT: ${log.overtimeHours}h (${log.overtimeStatus})">
                 ${icon('zap', 9)} +${Number(log.overtimeHours).toFixed(1)}h OT (${log.overtimeStatus === 'approved' ? 'Approved' : (log.overtimeStatus === 'rejected' ? 'Declined' : 'Pending')})
               </span>` : ''}
           </div>`
        : (aIn
          ? `<span class="co-dtr-active-chip"><span class="co-dtr-live-pulse-dot"></span> Active (PM)</span>`
          : `<span class="co-dtr-time-empty">&mdash;</span>`);

      const isPending = (log.approvalStatus || '') === 'pending_company';
      const isRejected = (log.approvalStatus || '') === 'rejected';

      const rawHrs = Number(log.hours || 0).toFixed(2);
      let hrsHtml = '';
      if (log.isTimeoutIneligible) {
        const otVal = Number(log.overtimeHours || 0);
        const regVal = Number((log.regularHours > 0 ? log.regularHours : (log.hours - otVal)) || 0);
        const credVal = Number(log.hoursCredited || 0);
        const credOt = log.overtimeStatus === 'approved' ? otVal : 0;
        const credReg = Math.max(0, credVal - credOt);
        const pendingReg = Math.max(0, regVal - credReg);
        hrsHtml = `
          <div class="co-dtr-hrs-box" title="Unlogged exit: ${pendingReg.toFixed(2)}h in escrow pending review${otVal > 0 ? ` · +${otVal.toFixed(2)}h OT reviewed separately` : ''}">
            <span class="co-dtr-hrs-val ${credVal > 0 ? 'co-dtr-hrs-val--valid' : 'co-dtr-hrs-val--rejected'}">${credVal.toFixed(2)} hrs</span>
            <span class="co-dtr-escrow-pill" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;">${credReg > 0 ? `${credReg.toFixed(1)}h Credited · ` : ''}${pendingReg.toFixed(2)}h Ineligible</span>
            ${otVal > 0 ? `
              <span class="co-dtr-escrow-pill" style="margin-top:2px;background:${log.overtimeStatus === 'approved' ? '#dcfce7;color:#166534;border-color:#bbf7d0;' : (log.overtimeStatus === 'rejected' ? '#fee2e2;color:#991b1b;border-color:#fca5a5;' : '#fef3c7;color:#b45309;border-color:#fde68a;')}">
                ${log.overtimeStatus === 'approved' ? `+${otVal.toFixed(2)}h OT Approved` : (log.overtimeStatus === 'rejected' ? `${otVal.toFixed(2)}h OT Declined` : `+${otVal.toFixed(2)}h OT Pending`)}
              </span>` : ''}
          </div>
        `;
      } else if (isPending) {
        const otVal = Number(log.overtimeHours || 0);
        const regVal = Number((log.regularHours > 0 ? log.regularHours : (log.hours - otVal)) || 0);
        const credVal = Number(log.hoursCredited || 0);
        const credOt = log.overtimeStatus === 'approved' ? otVal : 0;
        const credReg = Math.max(0, credVal - credOt);
        const pendingReg = Math.max(0, regVal - credReg);
        hrsHtml = `
          <div class="co-dtr-hrs-box" title="Regular hours pending review${otVal > 0 ? ` · +${otVal.toFixed(2)}h OT reviewed separately` : ''}">
            <span class="co-dtr-hrs-val co-dtr-hrs-val--pending">${regVal.toFixed(2)} hrs</span>
            <span class="co-dtr-escrow-pill">${credReg > 0 ? `${credReg.toFixed(1)}h Credited · ${pendingReg.toFixed(1)}h Escrow` : 'In Escrow'}</span>
            ${otVal > 0 ? `
              <span class="co-dtr-escrow-pill" style="margin-top:2px;background:${log.overtimeStatus === 'approved' ? '#dcfce7;color:#166534;border-color:#bbf7d0;' : (log.overtimeStatus === 'rejected' ? '#fee2e2;color:#991b1b;border-color:#fca5a5;' : '#fef3c7;color:#b45309;border-color:#fde68a;')}">
                ${log.overtimeStatus === 'approved' ? `+${otVal.toFixed(2)}h OT Approved` : (log.overtimeStatus === 'rejected' ? `${otVal.toFixed(2)}h OT Declined` : `+${otVal.toFixed(2)}h OT Pending`)}
              </span>` : ''}
          </div>
        `;
      } else if (isRejected) {
        const credVal = Number(log.hoursCredited || 0);
        const partialLabel = (log.autoMorningTimeout || log.morningValidity === 'Too Far') ? 'PM Valid · AM Rejected' : 'AM Valid · PM Rejected';
        hrsHtml = `
          <div class="co-dtr-hrs-box">
            <span class="co-dtr-hrs-val co-dtr-hrs-val--rejected">${credVal > 0 ? `${credVal.toFixed(2)} hrs` : `${rawHrs} hrs`}</span>
            <span class="co-dtr-rejected-pill">${credVal > 0 ? partialLabel : 'Rejected'}</span>
          </div>
        `;
      } else if (log.overtimeHours > 0) {
        const regHrs = Number((log.regularHours > 0 ? log.regularHours : (log.hours - log.overtimeHours)) || 0).toFixed(2);
        const otHrs = Number(log.overtimeHours).toFixed(2);
        if (log.overtimeStatus === 'approved') {
          const totHrs = (Number(regHrs) + Number(otHrs)).toFixed(2);
          hrsHtml = `
            <div class="co-dtr-hrs-box" title="${regHrs}h regular + ${otHrs}h overtime approved">
              <span class="co-dtr-hrs-val co-dtr-hrs-val--valid">${totHrs} hrs</span>
              <span class="co-dtr-hrs-sub" style="color:#166534;font-weight:700;">${regHrs}h + ${otHrs}h OT</span>
            </div>
          `;
        } else if (log.overtimeStatus === 'rejected') {
          hrsHtml = `
            <div class="co-dtr-hrs-box" title="${regHrs}h regular credited, ${otHrs}h overtime declined">
              <span class="co-dtr-hrs-val co-dtr-hrs-val--valid">${regHrs} hrs</span>
              <span class="co-dtr-hrs-sub" style="color:#dc2626;font-weight:700;">${otHrs}h OT Declined</span>
            </div>
          `;
        } else {
          hrsHtml = `
            <div class="co-dtr-hrs-box" title="${regHrs}h regular credited, ${otHrs}h overtime pending review">
              <span class="co-dtr-hrs-val co-dtr-hrs-val--valid">${regHrs} hrs</span>
              <span class="co-dtr-escrow-pill" style="background:#fef3c7;color:#b45309;border-color:#fde68a;">+${otHrs}h OT Escrow</span>
            </div>
          `;
        }
      } else if (isAbsent) {
        hrsHtml = `
          <div class="co-dtr-hrs-box">
            <span class="co-dtr-hrs-val co-dtr-hrs-val--zero">0.00 hrs</span>
          </div>
        `;
      } else {
        const hasSplitHrs = (log.morningHours > 0 || log.afternoonHours > 0);
        hrsHtml = `
          <div class="co-dtr-hrs-box">
            <span class="co-dtr-hrs-val co-dtr-hrs-val--valid">${rawHrs} hrs</span>
            ${hasSplitHrs ? `
              <span class="co-dtr-hrs-sub">AM: ${Number(log.morningHours || 0).toFixed(1)}h &bull; PM: ${Number(log.afternoonHours || 0).toFixed(1)}h</span>
            ` : ''}
          </div>
        `;
      }

      let actionHtml = `<span class="co-dtr-time-empty">&mdash;</span>`;
      if (isAbsent) {
        actionHtml = `
          <button type="button" class="co-dtr-btn-action co-dtr-btn-action--excuse js-excuse-absence-btn" data-log-id="${log.id}" title="Excuse this absence">
            ${icon('check', 11)} Excuse
          </button>
        `;
      } else if (isExcused) {
        actionHtml = `<span class="co-dtr-action-excused">${icon('shieldCheck', 11)} Excused</span>`;
      } else {
        const btns = [];
        if (log.isTimeoutIneligible && isPending) {
          btns.push(`
            <button type="button" class="co-dtr-btn-action co-dtr-btn-action--review js-review-attendance-btn" data-log-id="${log.id}" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;" title="Review unlogged exit">
              ${icon('alertTriangle', 11)} Review Exit
            </button>
          `);
        } else if (isPending) {
          btns.push(`
            <button type="button" class="co-dtr-btn-action co-dtr-btn-action--review js-review-attendance-btn" data-log-id="${log.id}" title="Review proof & decide">
              ${icon('camera', 11)} Review Proof
            </button>
          `);
        } else if (log.hasGeofenceExemption) {
          btns.push(`
            <button type="button" class="co-dtr-btn-action co-dtr-btn-action--view js-review-attendance-btn" data-log-id="${log.id}" title="View proof evidence">
              ${icon('eye', 11)} View Proof
            </button>
          `);
        }

        if (log.overtimeHours > 0 && log.overtimeStatus === 'pending') {
          btns.push(`
            <button type="button" class="co-dtr-btn-action js-review-ot-btn" data-log-id="${log.id}" style="background:#fef3c7;color:#b45309;border:1px solid #fde68a;" title="Review overtime request">
              ${icon('zap', 11)} Review OT
            </button>
          `);
        } else if (log.overtimeHours > 0 && log.overtimeStatus === 'approved') {
          btns.push(`<span class="co-dtr-action-excused" style="background:#dcfce7;color:#166534;border:1px solid #bbf7d0;" title="OT Approved (+${log.overtimeHours}h)">${icon('zap', 10)} OT Approved</span>`);
        }

        actionHtml = btns.length ? `<div style="display:flex;flex-direction:column;gap:4px;align-items:center;">${btns.join('')}</div>` : `<span class="co-dtr-time-empty">&mdash;</span>`;
      }

      const rowClass = [
        'co-dtr-tr',
        isAbsent ? 'co-dtr-tr--absent' : '',
        isPending ? 'co-dtr-tr--pending' : '',
        (mIn && !mOut) || (aIn && !aOut) ? 'co-dtr-tr--active' : '',
        isToday ? 'co-dtr-tr--today' : '',
      ].filter(Boolean).join(' ');

      const canBatchSelect = isLogBatchSelectable(log);
      const isLogChecked = canBatchSelect && selectedLogIds.has(Number(log.id));

      return `
        <tr class="${rowClass}" data-log-id="${log.id}">
          <td class="co-dtr-td co-dtr-td--center" style="width:36px;padding:8px 6px;">
            ${canBatchSelect
              ? `<input type="checkbox" class="dtr-log-checkbox" data-log-id="${log.id}" ${isLogChecked ? 'checked' : ''} title="Select for batch approval" style="width:15px;height:15px;cursor:pointer;accent-color:#005930;" />`
              : `<span style="color:#CBD5E1;font-size:0.7rem;">&middot;</span>`}
          </td>
          <td class="co-dtr-td">
            <div class="co-dtr-date-box">
              <div class="co-dtr-date-main">
                <span>${escapeHtml(log.dayLabel || log.date || '—')}</span>
                ${isToday ? `<span class="co-dtr-today-tag">TODAY</span>` : ''}
              </div>
              <div class="co-dtr-date-sub">${escapeHtml(log.rawDate || '')}</div>
            </div>
          </td>
          <td class="co-dtr-td co-dtr-td--center">${mInHtml}</td>
          <td class="co-dtr-td co-dtr-td--center">${mOutHtml}</td>
          <td class="co-dtr-td co-dtr-td--center">${aInHtml}</td>
          <td class="co-dtr-td co-dtr-td--center">${aOutHtml}</td>
          <td class="co-dtr-td co-dtr-td--right">${hrsHtml}</td>
          <td class="co-dtr-td co-dtr-td--center">${renderStatusBadge(log)}</td>
          <td class="co-dtr-td">${renderLocationCell(log)}</td>
          <td class="co-dtr-td co-dtr-td--center">${actionHtml}</td>
        </tr>
      `;
    }).join('');
  }

  function attachReviewButtonListeners() {
    backdrop.querySelectorAll('.dtr-log-checkbox').forEach(cb => {
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        const logId = Number(cb.dataset.logId);
        if (cb.checked) selectedLogIds.add(logId);
        else selectedLogIds.delete(logId);
        syncBatchDtrControls();
      });
    });

    backdrop.querySelectorAll('.js-review-attendance-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const logId = parseInt(btn.dataset.logId, 10);
        const log = logsData.find(l => l.id === logId);
        if (log) {
          openAttendanceReviewModal(log, studentInfo, () => {
            fetchAndRenderDtr();
          });
        }
      });
    });

    backdrop.querySelectorAll('.js-review-ot-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const logId = parseInt(btn.dataset.logId, 10);
        const log = logsData.find(l => l.id === logId);
        if (log) {
          openOvertimeReviewModal(log, studentInfo, () => {
            fetchAndRenderDtr();
          });
        }
      });
    });

    backdrop.querySelectorAll('.js-excuse-absence-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const logId = parseInt(btn.dataset.logId, 10);
        const reason = window.prompt('Enter reason for excusing this absence (e.g. Medical certificate presented, Official errand, Emergency):');
        if (!reason || !reason.trim()) return;

        btn.disabled = true;
        btn.textContent = 'Excusing...';
        try {
          const res = await apiPost(`/company/ojt-trainees/attendance/${logId}/excuse`, {
            excuse_reason: reason.trim(),
          });
          if (!res?.success) throw new Error(res?.message || 'Failed to excuse absence.');
          showToast('Absence excused successfully.');
          fetchAndRenderDtr();
        } catch (err) {
          alert(err.message || 'Error excusing absence.');
          btn.disabled = false;
          btn.textContent = 'Excuse';
        }
      });
    });

    backdrop.querySelector('#dtr-empty-reset-btn')?.addEventListener('click', () => {
      searchFilter = '';
      validityFilter = 'all';
      const searchInput = backdrop.querySelector('#dtr-modal-search-input');
      if (searchInput) searchInput.value = '';
      syncPillFilterState();
      updateTableOnly();
    });
  }

  function syncPillFilterState() {
    backdrop.querySelectorAll('.co-dtr-filter-pill').forEach(pill => {
      if (pill.dataset.filter === validityFilter) {
        pill.classList.add('is-active');
      } else {
        pill.classList.remove('is-active');
      }
    });
    const validitySelectEl = backdrop.querySelector('#dtr-modal-validity-filter');
    if (validitySelectEl) validitySelectEl.value = validityFilter;
  }

  function renderModalShell() {
    const init = (studentInfo.name || 'Student').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const filteredRows = getFilteredLogs();
    const progressPct = Math.min(100, Math.round(Number(summaryInfo.progressPct ?? 0)));
    const siteCompliancePct = ((summaryInfo.inSiteCount || 0) + (summaryInfo.tooFarCount || 0)) > 0
      ? Math.round(((summaryInfo.inSiteCount || 0) / ((summaryInfo.inSiteCount || 0) + (summaryInfo.tooFarCount || 0))) * 100)
      : null;

    backdrop.innerHTML = `
      <style id="co-dtr-custom-styles">
        .co-dtr-modal {
          max-width: 1140px;
          width: 95vw;
          border-radius: 16px;
          overflow: hidden;
          background: #ffffff;
          box-shadow: 0 25px 60px -15px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(15, 23, 42, 0.06);
          max-height: 92vh;
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
        }
        .co-dtr-header {
          border-bottom: 1px solid #E2E8F0;
          background: #FAFBFD;
          padding: 16px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .co-dtr-avatar {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          background: linear-gradient(135deg, rgba(0,89,48,0.12) 0%, rgba(16,185,129,0.18) 100%);
          color: var(--color-primary, #005930);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 1rem;
          box-shadow: inset 0 0 0 1px rgba(0,89,48,0.2);
          flex-shrink: 0;
        }
        .co-dtr-title {
          margin: 0;
          font-size: 1.1rem;
          font-weight: 800;
          color: #0F172A;
          letter-spacing: -0.01em;
        }
        .co-dtr-meta-line {
          margin: 4px 0 0;
          font-size: 0.77rem;
          color: #64748B;
          display: flex;
          align-items: center;
          gap: 7px;
          flex-wrap: wrap;
        }
        .co-dtr-meta-id {
          font-family: monospace;
          background: #F1F5F9;
          padding: 1px 6px;
          border-radius: 4px;
          color: #334155;
          font-size: 0.74rem;
          font-weight: 600;
        }
        .co-dtr-kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 12px;
          padding: 14px 24px;
          background: #F8FAFC;
          border-bottom: 1px solid #E2E8F0;
          flex-shrink: 0;
        }
        .co-dtr-kpi-card {
          background: #ffffff;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          box-shadow: 0 1px 3px rgba(0,0,0,0.03);
          transition: all 0.15s ease;
        }
        .co-dtr-kpi-card:hover {
          box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);
        }
        .co-dtr-kpi-card--danger {
          border-color: #FECACA;
          background: #FFFDFD;
        }
        .co-dtr-kpi-card--warning {
          border-color: #FDE68A;
          background: #FFFDF5;
        }
        .co-dtr-kpi-card__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          margin-bottom: 4px;
        }
        .co-dtr-kpi-card__label {
          font-size: 0.68rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #64748B;
        }
        .co-dtr-kpi-badge {
          font-size: 0.67rem;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: 99px;
        }
        .co-dtr-kpi-badge--primary {
          background: rgba(0,89,48,0.08);
          color: #005930;
        }
        .co-dtr-kpi-badge--warning {
          background: #FEF3C7;
          color: #92400E;
        }
        .co-dtr-kpi-card__val {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0F172A;
          font-variant-numeric: tabular-nums;
          line-height: 1.25;
        }
        .co-dtr-kpi-card__val--primary {
          color: var(--color-primary, #005930);
        }
        .co-dtr-kpi-card__val--danger {
          color: #DC2626;
        }
        .co-dtr-kpi-card__unit {
          font-size: 0.77rem;
          font-weight: 600;
          color: #64748B;
        }
        .co-dtr-kpi-card__sub {
          font-size: 0.71rem;
          color: #64748B;
          margin-top: 6px;
          font-weight: 500;
        }
        .co-dtr-prog-track {
          width: 100%;
          height: 6px;
          background: #E2E8F0;
          border-radius: 99px;
          overflow: hidden;
          margin-top: 8px;
        }
        .co-dtr-prog-fill {
          height: 100%;
          background: linear-gradient(90deg, #005930 0%, #10B981 100%);
          border-radius: 99px;
          transition: width 0.3s ease;
        }
        .co-dtr-kpi-pill-group {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          margin-top: 2px;
        }
        .co-dtr-kpi-stat-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 7px;
          border-radius: 99px;
          font-size: 0.71rem;
          font-weight: 700;
        }
        .co-dtr-kpi-stat-pill--success {
          background: #ECFDF5;
          color: #047857;
          border: 1px solid #A7F3D0;
        }
        .co-dtr-kpi-stat-pill--danger {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
        }
        .co-dtr-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 24px;
          border-bottom: 1px solid #E2E8F0;
          background: #ffffff;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .co-dtr-toolbar__left {
          display: flex;
          align-items: center;
          gap: 12px;
          flex: 1;
          min-width: 280px;
          flex-wrap: wrap;
        }
        .co-dtr-search-box {
          position: relative;
          min-width: 240px;
          max-width: 320px;
          flex: 1;
        }
        .co-dtr-search-icon {
          position: absolute;
          left: 10px;
          top: 50%;
          transform: translateY(-50%);
          color: #94A3B8;
          display: flex;
          pointer-events: none;
        }
        .co-dtr-search-input {
          width: 100%;
          padding: 6px 28px 6px 32px;
          font-size: 0.8rem;
          border: 1px solid #CBD5E1;
          border-radius: 8px;
          height: 35px;
          box-sizing: border-box;
          transition: all 0.15s ease;
        }
        .co-dtr-search-input:focus {
          outline: none;
          border-color: #005930;
          box-shadow: 0 0 0 3px rgba(0,89,48,0.1);
        }
        .co-dtr-search-clear {
          position: absolute;
          right: 8px;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          color: #94A3B8;
          cursor: pointer;
          padding: 2px;
          border-radius: 4px;
          display: none;
        }
        .co-dtr-search-clear:hover {
          color: #0F172A;
        }
        .co-dtr-filter-pills {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          max-width: 100%;
          padding-bottom: 2px;
        }
        .co-dtr-filter-pill {
          padding: 5px 11px;
          border-radius: 99px;
          font-size: 0.73rem;
          font-weight: 600;
          background: #F1F5F9;
          color: #475569;
          border: 1px solid transparent;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s ease;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .co-dtr-filter-pill:hover {
          background: #E2E8F0;
          color: #0F172A;
        }
        .co-dtr-filter-pill.is-active {
          background: #005930;
          color: #ffffff;
          border-color: #005930;
        }
        .co-dtr-filter-pill__count {
          font-size: 0.67rem;
          padding: 1px 5px;
          border-radius: 99px;
          background: rgba(0,0,0,0.08);
        }
        .co-dtr-filter-pill.is-active .co-dtr-filter-pill__count {
          background: rgba(255,255,255,0.25);
          color: #ffffff;
        }
        .co-dtr-filter-pill--alert {
          color: #B45309;
          background: #FFFBEB;
          border-color: #FDE68A;
        }
        .co-dtr-filter-pill--alert.is-active {
          background: #D97706;
          color: #ffffff;
          border-color: #D97706;
        }
        .co-dtr-toolbar__right {
          font-size: 0.76rem;
          color: #64748B;
          white-space: nowrap;
        }
        .co-dtr-table-wrap {
          overflow-x: auto;
          overflow-y: auto;
          flex: 1;
          background: #ffffff;
          min-height: 280px;
        }
        .co-dtr-table {
          width: 100%;
          min-width: 1020px;
          border-collapse: separate;
          border-spacing: 0;
          text-align: left;
        }
        .co-dtr-thead {
          position: sticky;
          top: 0;
          z-index: 3;
        }
        .co-dtr-th {
          background: #F8FAFC;
          padding: 9px 12px;
          font-size: 0.69rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #475569;
          border-bottom: 1px solid #E2E8F0;
          border-right: 1px solid #F1F5F9;
          box-sizing: border-box;
        }
        .co-dtr-th:last-child {
          border-right: none;
        }
        .co-dtr-th--group {
          text-align: center;
          border-bottom: 1px solid #CBD5E1;
        }
        .co-dtr-th--am {
          background: rgba(0,89,48,0.05);
          color: #005930;
          border-left: 1px solid #E2E8F0;
          border-right: 1px solid #E2E8F0;
        }
        .co-dtr-th--pm {
          background: rgba(59,130,246,0.04);
          color: #1D4ED8;
          border-right: 1px solid #E2E8F0;
        }
        .co-dtr-subhead-row {
          position: sticky;
          top: 31px;
          z-index: 2;
        }
        .co-dtr-subth {
          background: #F8FAFC;
          padding: 6px 10px;
          font-size: 0.66rem;
          font-weight: 700;
          text-transform: uppercase;
          color: #64748B;
          text-align: center;
          border-bottom: 1px solid #E2E8F0;
          border-right: 1px solid #F1F5F9;
        }
        .co-dtr-tr {
          border-bottom: 1px solid #F1F5F9;
          transition: background-color 0.12s ease;
        }
        .co-dtr-tr:hover {
          background: #F8FAFC;
        }
        .co-dtr-tr--absent {
          background: #FCFCFD;
        }
        .co-dtr-tr--absent:hover {
          background: #F8FAFC;
        }
        .co-dtr-tr--pending {
          background: #FFFDF8;
        }
        .co-dtr-tr--pending:hover {
          background: #FFFBEB;
        }
        .co-dtr-tr--today {
          box-shadow: inset 3px 0 0 #005930;
        }
        .co-dtr-td {
          padding: 9px 12px;
          vertical-align: middle;
          font-size: 0.81rem;
          border-bottom: 1px solid #F1F5F9;
          box-sizing: border-box;
        }
        .co-dtr-td--center {
          text-align: center;
        }
        .co-dtr-td--right {
          text-align: right;
        }
        .co-dtr-date-box {
          display: flex;
          flex-direction: column;
          gap: 2px;
          white-space: nowrap;
        }
        .co-dtr-date-main {
          font-weight: 700;
          font-size: 0.82rem;
          color: #0F172A;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .co-dtr-today-tag {
          font-size: 0.61rem;
          font-weight: 800;
          padding: 1px 5px;
          border-radius: 4px;
          background: #005930;
          color: #ffffff;
          letter-spacing: 0.04em;
        }
        .co-dtr-date-sub {
          font-size: 0.68rem;
          color: #94A3B8;
          font-family: monospace;
        }
        .co-dtr-time {
          font-weight: 600;
          color: #0F172A;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .co-dtr-time-empty {
          color: #94A3B8;
          font-weight: 500;
        }
        .co-dtr-time-wrap {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          flex-wrap: wrap;
        }
        .co-dtr-auto-tag {
          font-size: 0.62rem;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          background: #FEF3C7;
          color: #92400E;
          white-space: nowrap;
        }
        .co-dtr-active-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.72rem;
          font-weight: 700;
          color: #047857;
          background: #ECFDF5;
          border: 1px solid #A7F3D0;
          padding: 2px 7px;
          border-radius: 99px;
          white-space: nowrap;
        }
        .co-dtr-live-pulse-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 0 2px rgba(16,185,129,0.25);
          animation: coDtrPulse 1.8s infinite;
        }
        @keyframes coDtrPulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16,185,129,0.6); }
          70% { transform: scale(1); box-shadow: 0 0 0 5px rgba(16,185,129,0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16,185,129,0); }
        }
        .co-dtr-hrs-box {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
          white-space: nowrap;
        }
        .co-dtr-hrs-val {
          font-weight: 700;
          font-size: 0.83rem;
          font-variant-numeric: tabular-nums;
        }
        .co-dtr-hrs-val--valid {
          color: var(--color-primary, #005930);
        }
        .co-dtr-hrs-val--pending {
          color: #D97706;
        }
        .co-dtr-hrs-val--rejected {
          color: #DC2626;
          text-decoration: line-through;
        }
        .co-dtr-hrs-val--zero {
          color: #94A3B8;
          font-weight: 600;
        }
        .co-dtr-hrs-sub {
          font-size: 0.66rem;
          color: #94A3B8;
          font-weight: 500;
          font-variant-numeric: tabular-nums;
        }
        .co-dtr-escrow-pill {
          font-size: 0.63rem;
          font-weight: 700;
          color: #B45309;
          background: #FFFBEB;
          border: 1px solid #FDE68A;
          padding: 1px 5px;
          border-radius: 4px;
        }
        .co-dtr-rejected-pill {
          font-size: 0.63rem;
          font-weight: 700;
          color: #DC2626;
          background: #FEF2F2;
          border: 1px solid #FECACA;
          padding: 1px 5px;
          border-radius: 4px;
        }
        .co-dtr-status-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2.5px 8px;
          border-radius: 99px;
          font-size: 0.71rem;
          font-weight: 700;
          white-space: nowrap;
        }
        .co-dtr-status-badge--valid {
          background: #ECFDF5;
          color: #047857;
          border: 1px solid #A7F3D0;
        }
        .co-dtr-status-badge--pending {
          background: #FFFBEB;
          color: #B45309;
          border: 1px solid #FDE68A;
        }
        .co-dtr-status-badge--approved {
          background: #F0FDF4;
          color: #15803D;
          border: 1px solid #BBF7D0;
        }
        .co-dtr-status-badge--rejected {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
        }
        .co-dtr-status-badge--absent {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
        }
        .co-dtr-status-badge--excused {
          background: #F1F5F9;
          color: #475569;
          border: 1px solid #CBD5E1;
        }
        .co-dtr-status-badge--live {
          background: #EFF6FF;
          color: #1D4ED8;
          border: 1px solid #BFDBFE;
        }
        .co-dtr-status-badge--out-of-range {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
        }
        .co-dtr-status-badge--info {
          background: #EFF6FF;
          color: #1D4ED8;
          border: 1px solid #BFDBFE;
        }
        .co-dtr-status-badge--neutral {
          background: #F8FAFC;
          color: #475569;
          border: 1px solid #E2E8F0;
        }
        .co-dtr-loc-cell {
          display: flex;
          flex-direction: column;
          gap: 3px;
          align-items: flex-start;
          min-width: 170px;
        }
        .co-dtr-loc-cell__top {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .co-dtr-loc-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2.5px 8px;
          border-radius: 99px;
          font-size: 0.71rem;
          font-weight: 700;
          white-space: nowrap;
        }
        .co-dtr-loc-pill--in-site {
          background: #ECFDF5;
          color: #047857;
          border: 1px solid #A7F3D0;
        }
        .co-dtr-loc-pill--too-far {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
        }
        .co-dtr-loc-pill--exemption {
          background: #FFFBEB;
          color: #B45309;
          border: 1px solid #FDE68A;
        }
        .co-dtr-loc-pill--no-gps {
          background: #F1F5F9;
          color: #64748B;
          border: 1px solid #E2E8F0;
          font-weight: 600;
        }
        .co-dtr-loc-name {
          font-size: 0.71rem;
          color: #475569;
          font-weight: 500;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 210px;
        }
        .co-dtr-coords-pill {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 0.65rem;
          font-family: monospace;
          color: #64748B;
          background: #F1F5F9;
          padding: 1px 5px;
          border-radius: 4px;
          border: 1px solid #E2E8F0;
          white-space: nowrap;
        }
        .co-dtr-muted-loc {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #94A3B8;
          font-size: 0.75rem;
          font-weight: 500;
        }
        .co-dtr-muted-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #CBD5E1;
        }
        .co-dtr-excused-loc {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: #475569;
          font-size: 0.73rem;
          font-weight: 600;
        }
        .co-dtr-btn-action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 4px 10px;
          font-size: 0.73rem;
          font-weight: 700;
          border-radius: 6px;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s ease;
          border: 1px solid transparent;
        }
        .co-dtr-btn-action--review {
          background: #D97706;
          color: #ffffff;
          border-color: #B45309;
          box-shadow: 0 1px 2px rgba(217,119,6,0.25);
        }
        .co-dtr-btn-action--review:hover {
          background: #B45309;
        }
        .co-dtr-btn-action--excuse {
          background: #ffffff;
          color: #005930;
          border-color: rgba(0,89,48,0.3);
        }
        .co-dtr-btn-action--excuse:hover {
          background: rgba(0,89,48,0.06);
          border-color: #005930;
        }
        .co-dtr-btn-action--view {
          background: #ffffff;
          color: #475569;
          border-color: #CBD5E1;
        }
        .co-dtr-btn-action--view:hover {
          background: #F1F5F9;
          color: #0F172A;
        }
        .co-dtr-action-excused {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: #059669;
          font-size: 0.73rem;
          font-weight: 700;
        }
        .co-dtr-footer {
          border-top: 1px solid #E2E8F0;
          background: #FAFBFD;
          padding: 12px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .co-dtr-sync-indicator {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.75rem;
          color: #64748B;
        }
        .co-dtr-sync-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 0 2px rgba(16,185,129,0.25);
        }
        .co-dtr-batch-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 24px;
          background: #FFFDF5;
          border-bottom: 1px solid #FDE68A;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .co-dtr-batch-bar--selected {
          background: #ECFDF5;
          border-bottom-color: #A7F3D0;
        }
        .co-dtr-batch-bar__left {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          font-weight: 700;
          color: #92400E;
        }
        .co-dtr-batch-bar--selected .co-dtr-batch-bar__left {
          color: #065F46;
        }
        .co-dtr-batch-bar__actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .co-dtr-empty-state {
          padding: 48px 20px;
          text-align: center;
          color: #64748B;
        }
        .co-dtr-empty-icon {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: rgba(0,89,48,0.06);
          color: var(--color-primary, #005930);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 12px;
        }
        .co-dtr-empty-title {
          font-weight: 700;
          font-size: 0.92rem;
          color: #0F172A;
          margin-bottom: 4px;
        }
        .co-dtr-empty-desc {
          font-size: 0.79rem;
          color: #64748B;
          max-width: 380px;
          margin: 0 auto 12px;
        }
      </style>

      <div class="modal modal--visible co-dtr-modal">
        <!-- Modal Header -->
        <div class="co-dtr-header">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            <div class="co-dtr-avatar">
              ${init}
            </div>
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h3 class="co-dtr-title">${escapeHtml(studentInfo.name || 'Trainee')} &mdash; Daily Time Record (DTR)</h3>
                ${renderTodayDtrBadge(summaryInfo.todayDtr)}
              </div>
              <div class="co-dtr-meta-line">
                <span>${escapeHtml(studentInfo.program || 'OJT')}</span>
                ${studentInfo.student_id ? `<span class="co-dtr-meta-id">ID: ${escapeHtml(studentInfo.student_id)}</span>` : ''}
                &bull; Listing: <strong style="color:#0F172A;">${escapeHtml(studentInfo.posting_title || 'OJT Placement')}</strong>
                ${studentInfo.site_location ? `&bull; <span title="${escapeHtml(studentInfo.site_location)}">${icon('mapPin', 12)} ${escapeHtml(studentInfo.site_location.split(',')[0])}</span>` : ''}
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn--primary btn--sm" id="dtr-modal-print-btn" style="gap:5px;font-size:0.76rem;font-weight:700;background:#005930;color:#ffffff;border-color:#005930;">
              ${icon('printer', 13)} Print Official DTR
            </button>
            <button type="button" class="btn btn--outline btn--sm" id="dtr-modal-export-csv" style="gap:5px;font-size:0.76rem;font-weight:600;">
              ${icon('download', 13)} Export CSV
            </button>
            <button type="button" class="btn btn--ghost btn--sm" id="dtr-modal-refresh" title="Refresh DTR Logs" style="gap:5px;font-size:0.76rem;">
              ${icon('refreshCw', 13)} Refresh
            </button>
            <button type="button" id="dtr-modal-close" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:6px;border-radius:8px;display:flex;align-items:center;justify-content:center;">
              ${icon('x', 18)}
            </button>
          </div>
        </div>

        <!-- Summary KPI Strip -->
        <div class="co-dtr-kpi-grid">
          <!-- Card 1: Hours Rendered -->
          <div class="co-dtr-kpi-card">
            <div class="co-dtr-kpi-card__header">
              <span class="co-dtr-kpi-card__label">Total Hours Rendered</span>
              <span class="co-dtr-kpi-badge co-dtr-kpi-badge--primary">${progressPct}%</span>
            </div>
            <div class="co-dtr-kpi-card__val co-dtr-kpi-card__val--primary">
              ${summaryInfo.completedHours ?? 0} <span class="co-dtr-kpi-card__unit">/ ${summaryInfo.requiredHours ?? 600} hrs</span>
            </div>
            <div class="co-dtr-prog-track">
              <div class="co-dtr-prog-fill" style="width:${progressPct}%;"></div>
            </div>
          </div>

          <!-- Card 2: Attendance Days -->
          <div class="co-dtr-kpi-card">
            <div class="co-dtr-kpi-card__header">
              <span class="co-dtr-kpi-card__label">Total Days Logged</span>
              <span style="color:#64748B;">${icon('calendar', 13)}</span>
            </div>
            <div class="co-dtr-kpi-card__val">
              ${summaryInfo.totalLogs ?? 0} <span class="co-dtr-kpi-card__unit">Attendance Days</span>
            </div>
            <div class="co-dtr-kpi-card__sub">
              Shift: ${escapeHtml(studentInfo.shift_start || '08:00')} &ndash; ${escapeHtml(studentInfo.shift_end || '17:00')}
            </div>
          </div>

          <!-- Card 3: Location Compliance -->
          <div class="co-dtr-kpi-card">
            <div class="co-dtr-kpi-card__header">
              <span class="co-dtr-kpi-card__label">Location Compliance (50m)</span>
              <span style="color:#64748B;">${icon('mapPin', 13)}</span>
            </div>
            <div class="co-dtr-kpi-pill-group">
              <span class="co-dtr-kpi-stat-pill co-dtr-kpi-stat-pill--success" title="Punched within verified geofence boundary">
                ${icon('check', 12)} ${summaryInfo.inSiteCount ?? 0} In Site
              </span>
              <span class="co-dtr-kpi-stat-pill co-dtr-kpi-stat-pill--danger" title="Punched outside geofence boundary">
                ${icon('alertTriangle', 12)} ${summaryInfo.tooFarCount ?? 0} Too Far
              </span>
            </div>
            <div class="co-dtr-kpi-card__sub">
              ${siteCompliancePct != null ? `${siteCompliancePct}% on-site compliance rate` : 'Active geofence monitoring'}
            </div>
          </div>

          <!-- Card 4: Absences -->
          <div class="co-dtr-kpi-card ${(summaryInfo.unexcusedAbsenceCount > 0 ? 'co-dtr-kpi-card--danger' : '')}">
            <div class="co-dtr-kpi-card__header">
              <span class="co-dtr-kpi-card__label" style="${summaryInfo.unexcusedAbsenceCount > 0 ? 'color:#B91C1C;' : ''}">Unexcused Absences</span>
              <span style="color:${summaryInfo.unexcusedAbsenceCount > 0 ? '#DC2626' : '#10B981'};">
                ${summaryInfo.unexcusedAbsenceCount > 0 ? icon('alertCircle', 13) : icon('checkCircle', 13)}
              </span>
            </div>
            <div class="co-dtr-kpi-card__val ${(summaryInfo.unexcusedAbsenceCount > 0 ? 'co-dtr-kpi-card__val--danger' : '')}">
              ${summaryInfo.unexcusedAbsenceCount ?? 0} <span class="co-dtr-kpi-card__unit">Days</span>
            </div>
            <div class="co-dtr-kpi-card__sub" style="${summaryInfo.unexcusedAbsenceCount > 0 ? 'color:#B91C1C;font-weight:600;' : ''}">
              ${summaryInfo.unexcusedAbsenceCount > 0 ? 'Requires supervisor justification' : 'Zero unexcused absences'}
            </div>
          </div>

          <!-- Card 5 (Conditional): Pending Approvals -->
          ${(summaryInfo.pendingApprovalCount > 0) ? `
            <div class="co-dtr-kpi-card co-dtr-kpi-card--warning js-kpi-filter-pending" style="cursor:pointer;" title="Click to filter pending reviews">
              <div class="co-dtr-kpi-card__header">
                <span class="co-dtr-kpi-card__label" style="color:#B45309;">Off-Site Pending Review</span>
                <span class="co-dtr-kpi-badge co-dtr-kpi-badge--warning">Action Needed</span>
              </div>
              <div class="co-dtr-kpi-card__val" style="color:#D97706;">
                ${summaryInfo.pendingApprovalCount} <span class="co-dtr-kpi-card__unit" style="color:#B45309;">Needs Decision</span>
              </div>
              <div class="co-dtr-kpi-card__sub" style="color:#92400E;display:flex;align-items:center;gap:4px;font-weight:600;">
                ${icon('arrowRight', 11)} Click to view pending punches
              </div>
            </div>
          ` : ''}

          <!-- Card 6 (Conditional): Overtime Requests -->
          ${(summaryInfo.pendingOtCount > 0) ? `
            <div class="co-dtr-kpi-card js-kpi-filter-ot" style="cursor:pointer;border-color:#FDE68A;background:#FFFDF5;" title="Click to filter pending overtime">
              <div class="co-dtr-kpi-card__header">
                <span class="co-dtr-kpi-card__label" style="color:#B45309;">Overtime Requests</span>
                <span class="co-dtr-kpi-badge" style="background:#FEF3C7;color:#B45309;border:1px solid #FDE68A;">OT Action</span>
              </div>
              <div class="co-dtr-kpi-card__val" style="color:#D97706;">
                ${summaryInfo.pendingOtCount} <span class="co-dtr-kpi-card__unit" style="color:#B45309;">Needs Approval</span>
              </div>
              <div class="co-dtr-kpi-card__sub" style="color:#92400E;display:flex;align-items:center;gap:4px;font-weight:600;">
                ${icon('zap', 11)} Click to view overtime logs
              </div>
            </div>
          ` : ''}

          <!-- Card 7 (Conditional): Unlogged Exits -->
          ${(summaryInfo.ineligibleTimeoutCount > 0) ? `
            <div class="co-dtr-kpi-card co-dtr-kpi-card--danger js-kpi-filter-ineligible" style="cursor:pointer;" title="Click to filter unlogged exits">
              <div class="co-dtr-kpi-card__header">
                <span class="co-dtr-kpi-card__label" style="color:#991B1B;">Unlogged Exits</span>
                <span class="co-dtr-kpi-badge" style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;">Ineligible</span>
              </div>
              <div class="co-dtr-kpi-card__val" style="color:#DC2626;">
                ${summaryInfo.ineligibleTimeoutCount} <span class="co-dtr-kpi-card__unit" style="color:#991B1B;">Unverified</span>
              </div>
              <div class="co-dtr-kpi-card__sub" style="color:#7F1D1D;display:flex;align-items:center;gap:4px;font-weight:600;">
                ${icon('alertTriangle', 11)} Click to review unlogged exits
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Filter & Search Bar -->
        <div class="co-dtr-toolbar">
          <div class="co-dtr-toolbar__left">
            <div class="co-dtr-search-box">
              <span class="co-dtr-search-icon">${icon('search', 14)}</span>
              <input
                type="text"
                id="dtr-modal-search-input"
                class="co-dtr-search-input"
                value="${escapeHtml(searchFilter)}"
                placeholder="Search by date, day, or location..."
              />
              <button type="button" class="co-dtr-search-clear" id="dtr-modal-search-clear" title="Clear search">
                ${icon('x', 14)}
              </button>
            </div>

            <div class="co-dtr-filter-pills" id="dtr-modal-filter-pills">
              <button type="button" class="co-dtr-filter-pill ${validityFilter === 'all' ? 'is-active' : ''}" data-filter="all">
                All Logs <span class="co-dtr-filter-pill__count">${logsData.length}</span>
              </button>
              <button type="button" class="co-dtr-filter-pill ${validityFilter === 'in_site' ? 'is-active' : ''}" data-filter="in_site">
                In Site <span class="co-dtr-filter-pill__count">${summaryInfo.inSiteCount ?? 0}</span>
              </button>
              <button type="button" class="co-dtr-filter-pill ${validityFilter === 'too_far' ? 'is-active' : ''}" data-filter="too_far">
                Too Far <span class="co-dtr-filter-pill__count">${summaryInfo.tooFarCount ?? 0}</span>
              </button>
              ${(summaryInfo.pendingApprovalCount > 0) ? `
                <button type="button" class="co-dtr-filter-pill co-dtr-filter-pill--alert ${validityFilter === 'pending' ? 'is-active' : ''}" data-filter="pending">
                  ${icon('alertTriangle', 11)} Pending Review <span class="co-dtr-filter-pill__count">${summaryInfo.pendingApprovalCount}</span>
                </button>
              ` : ''}
              ${(summaryInfo.pendingOtCount > 0) ? `
                <button type="button" class="co-dtr-filter-pill ${validityFilter === 'pending_ot' ? 'is-active' : ''}" data-filter="pending_ot" style="color:#B45309;">
                  ${icon('zap', 11)} Pending OT <span class="co-dtr-filter-pill__count" style="background:#FEF3C7;color:#B45309;">${summaryInfo.pendingOtCount}</span>
                </button>
              ` : ''}
              ${(summaryInfo.ineligibleTimeoutCount > 0) ? `
                <button type="button" class="co-dtr-filter-pill ${validityFilter === 'unlogged_exit' ? 'is-active' : ''}" data-filter="unlogged_exit" style="color:#DC2626;">
                  ${icon('alertTriangle', 11)} Unlogged Exits <span class="co-dtr-filter-pill__count" style="background:#FEE2E2;color:#DC2626;">${summaryInfo.ineligibleTimeoutCount}</span>
                </button>
              ` : ''}
              <button type="button" class="co-dtr-filter-pill ${validityFilter === 'absent' ? 'is-active' : ''}" data-filter="absent">
                Absences <span class="co-dtr-filter-pill__count">${summaryInfo.unexcusedAbsenceCount ?? 0}</span>
              </button>
            </div>

            <!-- Fallback select for small screens -->
            <select id="dtr-modal-validity-filter" class="input" style="display:none;width:auto;height:34px;padding:4px 8px;font-size:0.78rem;">
              <option value="all" ${validityFilter === 'all' ? 'selected' : ''}>All Logs (${logsData.length})</option>
              <option value="in_site" ${validityFilter === 'in_site' ? 'selected' : ''}>In Site (${summaryInfo.inSiteCount ?? 0})</option>
              <option value="too_far" ${validityFilter === 'too_far' ? 'selected' : ''}>Too Far (${summaryInfo.tooFarCount ?? 0})</option>
              <option value="absent" ${validityFilter === 'absent' ? 'selected' : ''}>Absences (${summaryInfo.unexcusedAbsenceCount ?? 0})</option>
              <option value="no_gps" ${validityFilter === 'no_gps' ? 'selected' : ''}>No GPS</option>
              ${(summaryInfo.pendingApprovalCount > 0) ? `<option value="pending" ${validityFilter === 'pending' ? 'selected' : ''}>Pending Review (${summaryInfo.pendingApprovalCount})</option>` : ''}
              ${(summaryInfo.pendingOtCount > 0) ? `<option value="pending_ot" ${validityFilter === 'pending_ot' ? 'selected' : ''}>Pending Overtime (${summaryInfo.pendingOtCount})</option>` : ''}
              ${(summaryInfo.ineligibleTimeoutCount > 0) ? `<option value="unlogged_exit" ${validityFilter === 'unlogged_exit' ? 'selected' : ''}>Unlogged Exits (${summaryInfo.ineligibleTimeoutCount})</option>` : ''}
            </select>
          </div>

          <div class="co-dtr-toolbar__right" id="dtr-modal-count-label">
            Showing <strong>${filteredRows.length}</strong> of <strong>${logsData.length}</strong> daily records
          </div>
        </div>

        <!-- Batch Attendance & Overtime Approval Bar -->
        <div id="dtr-batch-bar" class="co-dtr-batch-bar" style="display:none;"></div>

        <!-- DTR Table Body with Two-Tier Grouped Headers -->
        <div class="co-dtr-table-wrap">
          <table class="co-dtr-table">
            <thead class="co-dtr-thead">
              <tr>
                <th rowspan="2" class="co-dtr-th" style="width:36px;min-width:36px;text-align:center;padding:8px 6px;">
                  <input type="checkbox" id="dtr-check-all-pending" title="Select all pending logs in view" style="width:15px;height:15px;cursor:pointer;accent-color:#005930;" />
                </th>
                <th rowspan="2" class="co-dtr-th" style="width:145px;min-width:135px;">Date &amp; Day</th>
                <th colspan="2" class="co-dtr-th co-dtr-th--group co-dtr-th--am">Morning Shift (AM)</th>
                <th colspan="2" class="co-dtr-th co-dtr-th--group co-dtr-th--pm">Afternoon Shift (PM)</th>
                <th rowspan="2" class="co-dtr-th" style="width:115px;min-width:105px;text-align:right;">Hrs Rendered</th>
                <th rowspan="2" class="co-dtr-th" style="width:125px;min-width:120px;text-align:center;">Status</th>
                <th rowspan="2" class="co-dtr-th" style="min-width:200px;">Location &amp; Geofence</th>
                <th rowspan="2" class="co-dtr-th" style="width:125px;min-width:125px;text-align:center;">Action</th>
              </tr>
              <tr class="co-dtr-subhead-row">
                <th class="co-dtr-subth" style="width:95px;">Time In</th>
                <th class="co-dtr-subth" style="width:105px;">Time Out</th>
                <th class="co-dtr-subth" style="width:95px;">Time In</th>
                <th class="co-dtr-subth" style="width:105px;">Time Out</th>
              </tr>
            </thead>
            <tbody id="dtr-modal-tbody">
              ${renderTableRowsHtml(filteredRows)}
            </tbody>
          </table>
        </div>

        <!-- Modal Footer -->
        <div class="co-dtr-footer">
          <span class="co-dtr-sync-indicator">
            <span class="co-dtr-sync-dot"></span>
            Real-time sync active &mdash; updates automatically as trainee logs attendance.
          </span>
          <button type="button" class="btn btn--outline btn--sm" id="dtr-modal-footer-close" style="font-weight:600;min-width:90px;">Close</button>
        </div>
      </div>
    `;

    backdrop.querySelector('#dtr-modal-close')?.addEventListener('click', close);
    backdrop.querySelector('#dtr-modal-footer-close')?.addEventListener('click', close);
    backdrop.querySelector('#dtr-modal-refresh')?.addEventListener('click', () => fetchAndRenderDtr());

    const searchInputEl = backdrop.querySelector('#dtr-modal-search-input');
    const searchClearEl = backdrop.querySelector('#dtr-modal-search-clear');
    const validitySelectEl = backdrop.querySelector('#dtr-modal-validity-filter');
    const tbodyEl = backdrop.querySelector('#dtr-modal-tbody');
    const countLabelEl = backdrop.querySelector('#dtr-modal-count-label');

    function updateClearButtonVisibility() {
      if (searchClearEl) {
        searchClearEl.style.display = searchFilter ? 'flex' : 'none';
      }
    }
    updateClearButtonVisibility();

    function updateTableOnly() {
      const rows = getFilteredLogs();
      if (tbodyEl) {
        tbodyEl.innerHTML = renderTableRowsHtml(rows);
        attachReviewButtonListeners();
      }
      if (countLabelEl) {
        countLabelEl.innerHTML = `Showing <strong>${rows.length}</strong> of <strong>${logsData.length}</strong> daily records`;
      }
      syncBatchDtrControls(rows);
    }

    function syncBatchDtrControls(visibleRows = getFilteredLogs()) {
      const batchBarEl = backdrop.querySelector('#dtr-batch-bar');
      const checkAllEl = backdrop.querySelector('#dtr-check-all-pending');
      if (!batchBarEl) return;

      const visibleSelectable = visibleRows.filter(isLogBatchSelectable);
      if (checkAllEl) {
        checkAllEl.disabled = visibleSelectable.length === 0;
        if (visibleSelectable.length > 0 && visibleSelectable.every(l => selectedLogIds.has(Number(l.id)))) {
          checkAllEl.checked = true;
          checkAllEl.indeterminate = false;
        } else if (visibleSelectable.some(l => selectedLogIds.has(Number(l.id)))) {
          checkAllEl.checked = false;
          checkAllEl.indeterminate = true;
        } else {
          checkAllEl.checked = false;
          checkAllEl.indeterminate = false;
        }
      }

      const allPendingAtt = logsData.filter(isAttendancePendingLog);
      const allPendingOt = logsData.filter(isOvertimePendingLog);
      const selectedLogs = logsData.filter(l => selectedLogIds.has(Number(l.id)));
      const selectedAtt = selectedLogs.filter(isAttendancePendingLog);
      const selectedOt = selectedLogs.filter(isOvertimePendingLog);

      if (allPendingAtt.length === 0 && allPendingOt.length === 0) {
        batchBarEl.style.display = 'none';
        batchBarEl.innerHTML = '';
        return;
      }

      const hasSelection = selectedLogs.length > 0;
      const targetAtt = hasSelection ? selectedAtt : allPendingAtt;
      const targetOt = hasSelection ? selectedOt : allPendingOt;

      batchBarEl.style.display = 'flex';
      batchBarEl.classList.toggle('co-dtr-batch-bar--selected', hasSelection);
      batchBarEl.innerHTML = `
        <div class="co-dtr-batch-bar__left">
          ${icon(hasSelection ? 'checkCircle' : 'alertTriangle', 15)}
          <span>
            ${hasSelection
              ? `${selectedLogs.length} pending log(s) selected for batch action`
              : `${allPendingAtt.length} pending attendance &middot; ${allPendingOt.length} pending overtime`}
          </span>
        </div>
        <div class="co-dtr-batch-bar__actions">
          ${hasSelection ? `
            <button type="button" class="btn btn--ghost btn--xs" id="dtr-batch-clear-btn" style="font-size:0.74rem;color:#475569;">
              Clear Selection
            </button>
          ` : `
            <button type="button" class="btn btn--outline btn--xs" id="dtr-batch-select-all-btn" style="font-size:0.74rem;font-weight:600;">
              Select All Pending (${allPendingAtt.length + allPendingOt.length > 0 ? logsData.filter(isLogBatchSelectable).length : 0})
            </button>
          `}
          ${targetAtt.length > 0 ? `
            <button type="button" class="btn btn--primary btn--xs" id="dtr-batch-approve-att-btn" style="background:#005930;border-color:#005930;gap:5px;font-size:0.75rem;font-weight:700;padding:5px 12px;">
              ${icon('checkCircle', 13)} ${hasSelection ? `Approve Selected Attendance (${targetAtt.length})` : `Batch Approve All Attendance (${targetAtt.length})`}
            </button>
          ` : ''}
          ${targetOt.length > 0 ? `
            <button type="button" class="btn btn--primary btn--xs" id="dtr-batch-approve-ot-btn" style="background:#D97706;border-color:#D97706;gap:5px;font-size:0.75rem;font-weight:700;padding:5px 12px;">
              ${icon('zap', 13)} ${hasSelection ? `Approve Selected OT (${targetOt.length})` : `Batch Approve All OT (${targetOt.length})`}
            </button>
          ` : ''}
        </div>
      `;

      batchBarEl.querySelector('#dtr-batch-clear-btn')?.addEventListener('click', () => {
        selectedLogIds.clear();
        updateTableOnly();
      });

      batchBarEl.querySelector('#dtr-batch-select-all-btn')?.addEventListener('click', () => {
        logsData.filter(isLogBatchSelectable).forEach(l => selectedLogIds.add(Number(l.id)));
        updateTableOnly();
      });

      batchBarEl.querySelector('#dtr-batch-approve-att-btn')?.addEventListener('click', async () => {
        const ids = targetAtt.map(l => Number(l.id));
        if (!ids.length) return;
        const estHrs = targetAtt.reduce((sum, l) => sum + Number((l.regularHours > 0 ? l.regularHours : (l.hours - Number(l.overtimeHours || 0))) || 0), 0);
        if (!confirm(`Batch approve ${ids.length} attendance record(s) (~${estHrs.toFixed(2)} regular hrs) for ${studentInfo.name || 'this trainee'}?`)) {
          return;
        }
        const btn = batchBarEl.querySelector('#dtr-batch-approve-att-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Approving...'; }
        try {
          const res = await apiPost('/company/ojt-trainees/attendance/batch-approve', { log_ids: ids });
          if (!res?.success) throw new Error(res?.message || 'Batch attendance approval failed.');
          selectedLogIds.clear();
          showToast(res.message || `Approved ${res.approved_count || ids.length} attendance log(s).`);
          apiCache.invalidate(['/company/ojt-trainees*']);
          await fetchAndRenderDtr();
        } catch (err) {
          alert(err.message || 'Batch attendance approval failed.');
          syncBatchDtrControls();
        }
      });

      batchBarEl.querySelector('#dtr-batch-approve-ot-btn')?.addEventListener('click', async () => {
        const ids = targetOt.map(l => Number(l.id));
        if (!ids.length) return;
        const estOt = targetOt.reduce((sum, l) => sum + Number(l.overtimeHours || 0), 0);
        if (!confirm(`Batch approve ${ids.length} overtime claim(s) (~${estOt.toFixed(2)} OT hrs) for ${studentInfo.name || 'this trainee'}? Only logs with approved regular attendance can be credited.`)) {
          return;
        }
        const btn = batchBarEl.querySelector('#dtr-batch-approve-ot-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Approving OT...'; }
        try {
          const res = await apiPost('/company/ojt-trainees/attendance/batch-approve-overtime', { log_ids: ids });
          if (!res?.success) throw new Error(res?.message || 'Batch overtime approval failed.');
          selectedLogIds.clear();
          showToast(res.message || `Approved ${res.approved_count || ids.length} overtime claim(s).`);
          apiCache.invalidate(['/company/ojt-trainees*']);
          await fetchAndRenderDtr();
        } catch (err) {
          alert(err.message || 'Batch overtime approval failed.');
          syncBatchDtrControls();
        }
      });
    }

    backdrop.querySelector('#dtr-check-all-pending')?.addEventListener('change', (e) => {
      const visibleSelectable = getFilteredLogs().filter(isLogBatchSelectable);
      if (e.target.checked) {
        visibleSelectable.forEach(l => selectedLogIds.add(Number(l.id)));
      } else {
        visibleSelectable.forEach(l => selectedLogIds.delete(Number(l.id)));
      }
      updateTableOnly();
    });

    syncBatchDtrControls(filteredRows);

    searchInputEl?.addEventListener('input', (e) => {
      searchFilter = e.target.value;
      updateClearButtonVisibility();
      updateTableOnly();
    });

    searchClearEl?.addEventListener('click', () => {
      searchFilter = '';
      if (searchInputEl) searchInputEl.value = '';
      updateClearButtonVisibility();
      updateTableOnly();
      searchInputEl?.focus();
    });

    backdrop.querySelectorAll('.co-dtr-filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        validityFilter = pill.dataset.filter;
        syncPillFilterState();
        updateTableOnly();
      });
    });

    backdrop.querySelector('.js-kpi-filter-pending')?.addEventListener('click', () => {
      validityFilter = 'pending';
      syncPillFilterState();
      updateTableOnly();
    });

    backdrop.querySelector('.js-kpi-filter-ot')?.addEventListener('click', () => {
      validityFilter = 'pending_ot';
      syncPillFilterState();
      updateTableOnly();
    });

    backdrop.querySelector('.js-kpi-filter-ineligible')?.addEventListener('click', () => {
      validityFilter = 'unlogged_exit';
      syncPillFilterState();
      updateTableOnly();
    });

    validitySelectEl?.addEventListener('change', (e) => {
      validityFilter = e.target.value;
      syncPillFilterState();
      updateTableOnly();
    });

    attachReviewButtonListeners();

    backdrop.querySelector('#dtr-modal-print-btn')?.addEventListener('click', () => {
      let companyUser = {};
      try { companyUser = JSON.parse(localStorage.getItem('hireme_user') || '{}'); } catch {}

      const studentData = {
        name: studentInfo.name || 'Student Trainee',
        student_id: studentInfo.student_id || ('CHMSU-' + (studentInfo.id || '')),
        program: studentInfo.program || studentInfo.course || 'Bachelor of Science in Information Technology',
        section: studentInfo.section || 'A',
        year_level: studentInfo.year_level || studentInfo.year || '4th Year',
        campus: studentInfo.campus || 'Alijis Campus, Bacolod City',
      };

      const companyData = {
        name: companyUser.company_name || companyUser.name || studentInfo.company || 'Host Training Establishment',
        department: studentInfo.department || studentInfo.posting_title || 'OJT Division',
        supervisor_name: companyUser.name || companyUser.contact_person || 'Host Company Supervisor',
        supervisor_title: 'Internship Supervisor / Mentor',
      };

      const coordinatorData = {
        name: studentInfo.coordinator_name || 'Prof. Mariene Labrador',
        title: 'OJT Academic Coordinator',
        college: 'College of Computer Studies',
        department: 'Department of Information Technology',
      };

      const deploymentData = {
        required_hours: summaryInfo.requiredHours || 600,
        start_date: studentInfo.start_date || studentInfo.deployed_at || '',
      };

      openDtrPrintModal({
        student: studentData,
        company: companyData,
        coordinator: coordinatorData,
        deployment: deploymentData,
        logs: logsData,
        progress: summaryInfo,
        role: 'company',
      });
    });

    backdrop.querySelector('#dtr-modal-export-csv')?.addEventListener('click', () => {
      const rows = getFilteredLogs();
      const headers = ['Date', 'Raw Date', 'Morning In', 'Morning Out', 'Afternoon In', 'Afternoon Out', 'Hours Rendered', 'Status', 'Location Validity', 'Distance (m)', 'Site Location'];
      const csvLines = [
        headers.join(','),
        ...rows.map(r => [
          `"${(r.dayLabel || r.date || '').replace(/"/g, '""')}"`,
          `"${(r.rawDate || '').replace(/"/g, '""')}"`,
          `"${(r.morningIn || r.timeIn || '—').replace(/"/g, '""')}"`,
          `"${(r.morningOut || '—').replace(/"/g, '""')}${r.autoMorningTimeout ? ' (Auto)' : ''}"`,
          `"${(r.afternoonIn || '—').replace(/"/g, '""')}"`,
          `"${(r.afternoonOut || r.timeOut || '—').replace(/"/g, '""')}${r.autoAfternoonTimeout ? ' (Auto)' : ''}"`,
          Number(r.hours || 0).toFixed(2),
          `"${(r.status || '').replace(/"/g, '""')}"`,
          `"${(r.locationValidity || 'No GPS').replace(/"/g, '""')}"`,
          r.distanceMeters != null ? r.distanceMeters : '',
          `"${(r.siteLocation || '').replace(/"/g, '""')}"`,
        ].join(','))
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (studentInfo.name || 'trainee').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.download = `dtr-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  window.__activeCompanyDtrModal = {
    studentId,
    refresh: () => fetchAndRenderDtr(),
  };

  await fetchAndRenderDtr();
}

// Helpers
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderEmptyState() {
  return `
    <div style="background:#ffffff;border:1px solid var(--border-light, #E2E8F0);border-radius:12px;padding:48px 24px;text-align:center;">
      <div style="width:48px;height:48px;border-radius:50%;background:rgba(0,89,48,0.06);color:var(--color-primary, #005930);display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">
        ${icon('clipboardList', 24)}
      </div>
      <h4 style="margin:0 0 6px;font-size:1rem;font-weight:700;color:var(--text-primary);">No matching trainees found</h4>
      <p style="margin:0;font-size:0.82rem;color:var(--text-secondary);max-width:440px;margin:0 auto;">
        Interns will appear here once their practicum is officially approved and started by their academic coordinator.
      </p>
    </div>
  `;
}

function renderLoadingSkeleton() {
  return `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div style="background:#ffffff;border:1px solid var(--border-light, #E2E8F0);border-radius:12px;padding:20px;">
        <div class="skeleton" style="height:24px;width:35%;margin-bottom:10px;"></div>
        <div class="skeleton" style="height:16px;width:60%;margin-bottom:16px;"></div>
        <div class="skeleton skeleton--card" style="height:80px;"></div>
      </div>
    </div>
  `;
}
