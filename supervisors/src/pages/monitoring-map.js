/* ===========================
   OJT Monitoring Page — Supervisor Portal
   Executive UI/UX Redesign matching CHMSU Portal Theme
   =========================== */

import { icon } from '../components/icons.js';
import { apiFetch, apiGet, apiCache, storageUrl, directStorageUrl } from '../api/client.js';
import { getState } from '../store.js';
import { openDtrPrintModal } from '@shared/dtr-print-modal.js';
import { openSupervisorHoursModal } from '../components/supervisor-hours-modal.js';
import { showToast } from '../components/ui-feedback.js';

/* ── Module state ── */
let mapInstance   = null;
let markersLayer  = null;
let logsLayer     = null;
let allCompanies  = [];
let currentFilter = 'all';
let currentSearch = '';
let activeStudentMarkers = {};

/* ── Brand Theme Colors ── */
const THEME = {
  primary:   '#005930', // CHMSU Forest Green
  primaryBg: 'rgba(0, 89, 48, 0.08)',
  emerald:   '#059669', // On Track / Success
  emeraldBg: 'rgba(5, 150, 105, 0.10)',
  amber:     '#D97706', // Warning / In Progress
  amberBg:   'rgba(217, 119, 6, 0.10)',
  rose:      '#DC2626', // Flagged / Error
  roseBg:    'rgba(220, 38, 38, 0.10)',
  sky:       '#0284C7', // Neutral Info
  skyBg:     'rgba(2, 132, 199, 0.10)',
};

/* ══════════════════════════════════════
   ENTRY POINT
══════════════════════════════════════ */
export default function monitoringMapPage(container) {
  container.innerHTML = `
    <div class="mon-wrap">

      <!-- Page Head -->
      <div class="mon-page-head anim-fade-in-up">
        <div class="mon-page-head__title-group">
          <h2 class="mon-page-head__title">
            <span class="mon-head-icon">${icon('map', 20)}</span>
            OJT Monitoring &amp; Site Geofencing
          </h2>
          <p class="mon-page-head__sub">
            Track host training sites, real-time student check-in geolocations, and cumulative hours progress.
          </p>
        </div>
        <div class="mon-page-head__actions">
          <button id="mon-batch-add-hours-btn" class="btn btn--outline btn--sm tr2-btn-sky" title="Batch credit coordinator hours (seminars, events, orientations) to active trainees">
            ${icon('award', 14)} Add Hours
          </button>
          <button id="mon-refresh-btn" class="btn btn--outline btn--sm" title="Refresh monitoring data">
            ${icon('refreshCw', 14)} Refresh
          </button>
          <a href="#/trainees" class="btn btn--primary btn--sm">
            ${icon('users', 14)} Trainees Directory
          </a>
        </div>
      </div>

      <!-- Main Content View -->
      <div id="mon-view" class="anim-fade-in-up"></div>
    </div>
  `;

  const batchAddHoursBtn = container.querySelector('#mon-batch-add-hours-btn');
  if (batchAddHoursBtn) {
    batchAddHoursBtn.addEventListener('click', () => {
      openMonitoringSupervisorHours({
        triggerBtn: batchAddHoursBtn,
        mode: 'batch',
        onAfterSave: () => loadOverview(container),
      });
    });
  }

  const refreshBtn = container.querySelector('#mon-refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      refreshBtn.disabled = true;
      refreshBtn.innerHTML = `${icon('refreshCw', 14)} Refreshing...`;
      loadOverview(container).finally(() => {
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = `${icon('refreshCw', 14)} Refresh`;
      });
    });
  }

  loadOverview(container);
  return () => destroyMap();
}

let resizeHandler = null;

function normalizeMonitoringTrainee(s, companyName = '') {
  if (!s) return null;
  const isActiveMon = !s.status || s.status === 'active' || s.status === 'flagged';
  return {
    ...s,
    status: isActiveMon ? 'Active OJT' : s.status,
    isEligibleForSupervisorHours: isActiveMon && !s.is_pulled_out,
    company: s.company || companyName || 'Assigned Host Site',
    section: s.section || 'Unassigned Section',
    supervisorHours: Number(s.supervisorHours ?? 0),
    supervisorRequiredHours: Number(s.supervisorRequiredHours ?? 100),
    companyHours: Number(s.companyHours ?? s.completedHours ?? 0),
    companyRequiredHours: Number(s.companyRequiredHours ?? Math.max(0, (s.requiredHours || 600) - (s.supervisorRequiredHours ?? 100))),
  };
}

async function fetchCanonicalTrainees() {
  try {
    const res = await apiGet('/supervisor/trainees', 60_000);
    if (res && Array.isArray(res.data)) return res.data;
  } catch { /* fallback below */ }
  try {
    const mockRes = await apiFetch('trainees');
    if (Array.isArray(mockRes)) return mockRes;
    if (mockRes && Array.isArray(mockRes.data)) return mockRes.data;
  } catch { /* ignore */ }
  return [];
}

async function reloadMonitoringCompanies() {
  apiCache.invalidate(['/supervisor/monitoring*', '/supervisor/trainees*']);
  let companies = null;
  try {
    const res = await apiGet('/supervisor/monitoring');
    if (res && Array.isArray(res.data)) companies = res.data;
  } catch { /* fallback */ }
  if (!companies) companies = await apiFetch('monitoring');
  allCompanies = Array.isArray(companies) ? companies : [];
  return allCompanies;
}

async function openMonitoringSupervisorHours({
  triggerBtn = null,
  mode = 'batch',
  student = null,
  company = null,
  siteStudents = [],
  onAfterSave = null,
} = {}) {
  const prevHtml = triggerBtn ? triggerBtn.innerHTML : null;
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.innerHTML = `${icon('clock', 12)} Loading...`;
  }

  try {
    const canonicalList = await fetchCanonicalTrainees();
    const byId = new Map(canonicalList.map(t => [Number(t.id), t]));

    const resolvedAll = canonicalList.length > 0
      ? canonicalList
      : allCompanies.flatMap(co => (co.students || []).map(s => normalizeMonitoringTrainee(s, co.company)));

    let targetStudent = null;
    if (mode === 'single' && student) {
      targetStudent = byId.get(Number(student.id)) || normalizeMonitoringTrainee(student, company?.company);
    }

    const preselected = Array.isArray(siteStudents) && siteStudents.length > 0
      ? siteStudents.map(s => byId.get(Number(s.id)) || normalizeMonitoringTrainee(s, company?.company)).filter(Boolean)
      : [];

    openSupervisorHoursModal({
      mode,
      student: targetStudent,
      allTrainees: resolvedAll,
      selectedStudents: preselected,
      onSaved: async (res) => {
        showToast(res?.message || 'Coordinator hours credited successfully!', 'success');
        if (typeof onAfterSave === 'function') {
          await onAfterSave(res);
        }
      },
    });
  } catch (err) {
    showToast(err?.message || 'Failed to load trainee hours data.', 'error');
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.innerHTML = prevHtml;
    }
  }
}

/* ── Clean numeric hours formatting (prevents 10.239999999999998 floating point artifacts) ── */
function fmtHours(h) {
  if (h == null || isNaN(h)) return 0;
  const num = Number(h);
  return Number.isInteger(num) ? num : parseFloat(num.toFixed(1));
}

/* ── Destroy Leaflet map cleanly ── */
function destroyMap() {
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }
  if (mapInstance) {
    try {
      mapInstance.remove();
    } catch (_) {}
    mapInstance  = null;
    markersLayer = null;
    logsLayer    = null;
  }
}

const vr = c => c.querySelector('#mon-view');

/* ══════════════════════════════════════
   FETCH DATA
══════════════════════════════════════ */
async function loadOverview(container) {
  const el = vr(container);
  if (!el) return;
  el.innerHTML = `
    <div class="mon-skeleton-stats">
      ${[1, 2, 3, 4].map(() => `<div class="skeleton" style="height:92px;border-radius:var(--radius-xl)"></div>`).join('')}
    </div>
    <div class="mon-skeleton-filter skeleton" style="height:46px;border-radius:var(--radius-lg);margin-bottom:var(--space-5);"></div>
    <div class="mon-grid">
      ${[1, 2, 3, 4, 5, 6].map(() => `<div class="skeleton" style="height:280px;border-radius:var(--radius-xl)"></div>`).join('')}
    </div>`;

  try {
    let companies = null;
    try {
      const res = await apiGet('/supervisor/monitoring');
      if (res && Array.isArray(res.data)) companies = res.data;
    } catch (_) {}
    if (!companies) companies = await apiFetch('monitoring/overview');

    allCompanies = Array.isArray(companies) ? companies : [];
    renderOverview(container, allCompanies);
  } catch (err) {
    const elErr = vr(container);
    if (elErr) {
      elErr.innerHTML = `
        <div class="tr2-empty">
          <div class="tr2-empty__icon">${icon('alertTriangle', 36)}</div>
          <h3>Failed to load monitoring data</h3>
          <p>${err.message || 'Please check your connection and try again.'}</p>
          <button id="mon-retry-btn" class="btn btn--primary btn--sm" style="margin-top:var(--space-3)">
            ${icon('refreshCw', 14)} Retry
          </button>
        </div>`;
      elErr.querySelector('#mon-retry-btn')?.addEventListener('click', () => loadOverview(container));
    }
  }
}

/* ══════════════════════════════════════
   VIEW 1 — Overview (Sites Grid & KPIs)
══════════════════════════════════════ */
function renderOverview(container, companies) {
  destroyMap();
  const view = vr(container);
  if (!view) return;

  const totalSites    = companies.length;
  const totalTrainees = companies.reduce((a, c) => a + (c.activeCount || c.students?.length || 0), 0);

  // Group progress computation helper
  const getAvg = co => co.students && co.students.length
    ? Math.round(co.students.reduce((a, s) => a + Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100)), 0) / co.students.length)
    : 0;

  const onTrackSites = companies.filter(co => {
    const hasFlag = co.students?.some(s => s.status === 'flagged');
    return !hasFlag && getAvg(co) >= 60;
  }).length;

  const flaggedSites = companies.filter(co => co.students?.some(s => s.status === 'flagged')).length;

  view.innerHTML = `
    <!-- ── KPI Strip ── -->
    <div class="mon-kpi-strip">
      <div class="mon-stat-card">
        <div class="mon-stat-card__top">
          <span class="mon-stat-card__label">Active OJT Sites</span>
          <div class="mon-stat-card__icon" style="background:${THEME.primaryBg};color:${THEME.primary}">
            ${icon('building', 18)}
          </div>
        </div>
        <div class="mon-stat-card__val">${totalSites}</div>
        <div class="mon-stat-card__footer">
          <span class="mon-stat-card__trend mon-trend--good">Approved partner sites</span>
        </div>
      </div>

      <div class="mon-stat-card">
        <div class="mon-stat-card__top">
          <span class="mon-stat-card__label">Deployed Trainees</span>
          <div class="mon-stat-card__icon" style="background:${THEME.skyBg};color:${THEME.sky}">
            ${icon('users', 18)}
          </div>
        </div>
        <div class="mon-stat-card__val">${totalTrainees}</div>
        <div class="mon-stat-card__footer">
          <span class="mon-stat-card__trend mon-trend--neutral">Total students on-site</span>
        </div>
      </div>

      <div class="mon-stat-card">
        <div class="mon-stat-card__top">
          <span class="mon-stat-card__label">Sites On Track</span>
          <div class="mon-stat-card__icon" style="background:${THEME.emeraldBg};color:${THEME.emerald}">
            ${icon('checkCircle', 18)}
          </div>
        </div>
        <div class="mon-stat-card__val">${onTrackSites}</div>
        <div class="mon-stat-card__footer">
          <span class="mon-stat-card__trend mon-trend--good">&ge;60% target pace</span>
        </div>
      </div>

      <div class="mon-stat-card">
        <div class="mon-stat-card__top">
          <span class="mon-stat-card__label">Action Required</span>
          <div class="mon-stat-card__icon" style="background:${flaggedSites > 0 ? THEME.roseBg : THEME.emeraldBg};color:${flaggedSites > 0 ? THEME.rose : THEME.emerald}">
            ${icon(flaggedSites > 0 ? 'alertTriangle' : 'shieldCheck', 18)}
          </div>
        </div>
        <div class="mon-stat-card__val" style="color:${flaggedSites > 0 ? THEME.rose : 'inherit'}">${flaggedSites > 0 ? flaggedSites : 'None'}</div>
        <div class="mon-stat-card__footer">
          <span class="mon-stat-card__trend ${flaggedSites > 0 ? 'mon-trend--warn' : 'mon-trend--good'}">
            ${flaggedSites > 0 ? 'Sites with flagged logs' : 'All geofences clear'}
          </span>
        </div>
      </div>
    </div>

    <!-- ── Search & Filter Controls ── -->
    <div class="mon-filter-bar">
      <div class="mon-search-box">
        <span class="mon-search-icon">${icon('search', 15)}</span>
        <input
          type="text"
          id="mon-search-input"
          class="mon-search-input"
          placeholder="Search by company name, job posting, or location..."
          value="${escapeHtml(currentSearch)}"
        />
        ${currentSearch ? `<button id="mon-search-clear" class="mon-search-clear" title="Clear search">${icon('x', 13)}</button>` : ''}
      </div>

      <div class="mon-filter-tabs" id="mon-filter-tabs">
        <button class="mon-filter-btn ${currentFilter === 'all' ? 'mon-filter-btn--active' : ''}" data-filter="all">
          All Sites <span class="mon-filter-count">${totalSites}</span>
        </button>
        <button class="mon-filter-btn ${currentFilter === 'on_track' ? 'mon-filter-btn--active' : ''}" data-filter="on_track">
          On Track <span class="mon-filter-count">${onTrackSites}</span>
        </button>
        <button class="mon-filter-btn ${currentFilter === 'flagged' ? 'mon-filter-btn--active' : ''}" data-filter="flagged">
          Needs Attention ${flaggedSites > 0 ? `<span class="mon-filter-count mon-filter-count--warn">${flaggedSites}</span>` : ''}
        </button>
      </div>
    </div>

    <!-- ── Cards Grid Container ── -->
    <div id="mon-grid-container">
      ${renderFilteredGrid(companies)}
    </div>
  `;

  // Bind search & filter events
  const searchInput = view.querySelector('#mon-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      currentSearch = e.target.value.trim();
      updateGridDisplay(container, companies);
    });
  }

  const searchClear = view.querySelector('#mon-search-clear');
  if (searchClear) {
    searchClear.addEventListener('click', () => {
      currentSearch = '';
      if (searchInput) searchInput.value = '';
      updateGridDisplay(container, companies);
    });
  }

  view.querySelectorAll('.mon-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      view.querySelectorAll('.mon-filter-btn').forEach(b => b.classList.remove('mon-filter-btn--active'));
      btn.classList.add('mon-filter-btn--active');
      currentFilter = btn.dataset.filter;
      updateGridDisplay(container, companies);
    });
  });

  bindCardClickEvents(view, container);
}

/* ── Filter logic ── */
function getFilteredCompanies(companies) {
  return companies.filter(co => {
    // Tab filter
    const hasFlag = co.students?.some(s => s.status === 'flagged');
    const avgPct  = co.students?.length
      ? Math.round(co.students.reduce((a, s) => a + Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100)), 0) / co.students.length)
      : 0;

    if (currentFilter === 'flagged' && !hasFlag) return false;
    if (currentFilter === 'on_track' && (hasFlag || avgPct < 60)) return false;

    // Search query
    if (currentSearch) {
      const q = currentSearch.toLowerCase();
      const matchName    = co.company?.toLowerCase().includes(q);
      const matchPosting = co.postingTitle?.toLowerCase().includes(q);
      const matchAddr    = co.companyAddress?.toLowerCase().includes(q);
      const matchStudent = co.students?.some(s => s.name?.toLowerCase().includes(q));
      if (!matchName && !matchPosting && !matchAddr && !matchStudent) return false;
    }

    return true;
  });
}

function renderFilteredGrid(companies) {
  const filtered = getFilteredCompanies(companies);

  if (!filtered.length) {
    return `
      <div class="tr2-empty" style="padding:var(--space-10) var(--space-4);">
        <div class="tr2-empty__icon">${icon('search', 36)}</div>
        <h3>No matching OJT sites found</h3>
        <p>Try adjusting your search criteria or switching the filter tab.</p>
      </div>`;
  }

  return `
    <div class="mon-grid">
      ${filtered.map(co => siteCard(co)).join('')}
    </div>`;
}

function updateGridDisplay(container, companies) {
  const gridContainer = container.querySelector('#mon-grid-container');
  if (!gridContainer) return;
  gridContainer.innerHTML = renderFilteredGrid(companies);
  bindCardClickEvents(gridContainer, container);
}

function bindCardClickEvents(scope, container) {
  scope.querySelectorAll('.mon-site-card').forEach(card => {
    card.addEventListener('click', () => {
      const pid = parseInt(card.dataset.pid);
      const co = allCompanies.find(c => c.postingId === pid);
      if (co) openCompanyDetail(container, co);
    });
  });
}

/* ── Refined Site Card HTML ── */
function siteCard(co) {
  const students   = co.students || [];
  const hasFlagged = students.some(s => s.status === 'flagged');
  const avgPct     = students.length
    ? Math.round(students.reduce((a, s) => a + Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100)), 0) / students.length)
    : 0;

  // Status configuration
  let statusText  = 'In Progress';
  let statusClass = 'mon-pill--amber';
  let statusIcon  = 'clock';

  if (hasFlagged) {
    statusText  = 'Needs Attention';
    statusClass = 'mon-pill--red';
    statusIcon  = 'alertTriangle';
  } else if (avgPct >= 75) {
    statusText  = 'On Track';
    statusClass = 'mon-pill--green';
    statusIcon  = 'checkCircle';
  } else if (avgPct < 30) {
    statusText  = 'Early Stage';
    statusClass = 'mon-pill--neutral';
    statusIcon  = 'compass';
  }

  const totalHrs   = fmtHours(students.reduce((a, s) => a + (s.completedHours || 0), 0));
  const reqHrs     = fmtHours(students.reduce((a, s) => a + (s.requiredHours || 0), 0));
  const preview    = students.slice(0, 4);
  const extraCount = students.length - preview.length;
  const initial    = (co.company || 'C').trim().charAt(0).toUpperCase();

  return `
    <div class="mon-site-card ${hasFlagged ? 'mon-site-card--flagged' : ''}" data-pid="${co.postingId}">

      <!-- Top Row: Avatar, Names, and Status Pill -->
      <div class="mon-site-card__header">
        <div class="mon-site-avatar">
          <span>${initial}</span>
          ${hasFlagged ? `<span class="mon-avatar-alert-dot" title="Flagged student activity"></span>` : ''}
        </div>
        <div class="mon-site-card__title-col">
          <h3 class="mon-site-card__company" title="${escapeHtml(co.company || '')}">${escapeHtml(co.company || 'Host Company')}</h3>
          <p class="mon-site-card__role">
            <span class="mon-role-ic">${icon('briefcase', 13)}</span>
            <span>${escapeHtml(co.postingTitle || 'OJT Placement')}</span>
          </p>
        </div>
        <div class="mon-status-pill ${statusClass}">
          ${icon(statusIcon, 12)} ${statusText}
        </div>
      </div>

      <!-- Address / Location Row -->
      <div class="mon-site-card__location" title="${escapeHtml(co.companyAddress || 'No address specified')}">
        <span class="mon-loc-ic">${icon('mapPin', 13)}</span>
        <span class="mon-loc-text">${escapeHtml(co.companyAddress || 'Location on file')}</span>
      </div>

      <!-- Compact Metrics Badges -->
      <div class="mon-site-card__chips">
        <span class="mon-chip">
          ${icon('users', 12)} <strong>${co.activeCount || students.length}</strong> Trainee${(co.activeCount || students.length) !== 1 ? 's' : ''}
        </span>
        ${reqHrs > 0 ? `
          <span class="mon-chip">
            ${icon('clock', 12)} <strong>${totalHrs}</strong> / ${reqHrs} hrs
          </span>
        ` : ''}
      </div>

      <!-- Progress Track -->
      <div class="mon-site-card__progress">
        <div class="mon-prog-meta">
          <span class="mon-prog-lbl">Group Avg. Completion</span>
          <span class="mon-prog-pct" style="color:${hasFlagged ? THEME.rose : avgPct >= 60 ? THEME.emerald : THEME.amber}">${avgPct}%</span>
        </div>
        <div class="mon-track">
          <div class="mon-track__fill" style="width:${avgPct}%;background:${hasFlagged ? THEME.rose : avgPct >= 60 ? THEME.emerald : THEME.amber}"></div>
        </div>
      </div>

      <!-- Footer: Avatar Stack + Open Button -->
      <div class="mon-site-card__footer">
        <div class="mon-avatar-group">
          ${preview.map(s => `
            <div class="mon-avatar-dot" title="${escapeHtml(s.name || '')}">
              ${escapeHtml(s.initials || s.name?.[0] || 'S')}
            </div>
          `).join('')}
          ${extraCount > 0 ? `<div class="mon-avatar-dot mon-avatar-dot--more">+${extraCount}</div>` : ''}
        </div>
        <button class="mon-card-action" tabindex="-1" aria-label="View Site">
          <span>View Site</span>
          ${icon('chevronRight', 13)}
        </button>
      </div>

    </div>
  `;
}

/* ══════════════════════════════════════
   VIEW 2 — Company Detail (Map + Trainees)
══════════════════════════════════════ */
function openCompanyDetail(container, company) {
  const view       = vr(container);
  const students   = company.students || [];
  const hasFlagged = students.some(s => s.status === 'flagged');
  const avgPct     = students.length
    ? Math.round(students.reduce((a, s) => a + Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100)), 0) / students.length)
    : 0;
  const initial    = (company.company || 'C').trim().charAt(0).toUpperCase();

  view.innerHTML = `
    <!-- ── Breadcrumb Navigation ── -->
    <div class="mon-nav-bar">
      <button class="mon-back-link" id="mon-back-overview">
        ${icon('arrowLeft', 14)} Back to All Sites
      </button>
      <span class="mon-nav-sep">/</span>
      <span class="mon-nav-current">${escapeHtml(company.company || 'Company')}</span>
    </div>

    <!-- ── Executive Company Hero Banner ── -->
    <div class="mon-co-header">
      <div class="mon-co-header__profile">
        <div class="mon-co-avatar">${initial}</div>
        <div class="mon-co-header__info">
          <div class="mon-co-header__tags">
            <span class="mon-status-pill ${hasFlagged ? 'mon-pill--red' : avgPct >= 60 ? 'mon-pill--green' : 'mon-pill--amber'}">
              ${icon(hasFlagged ? 'alertTriangle' : avgPct >= 60 ? 'checkCircle' : 'clock', 11)}
              ${hasFlagged ? 'Needs Attention' : avgPct >= 60 ? 'On Track' : 'In Progress'}
            </span>
          </div>
          <h2 class="mon-co-header__title">${escapeHtml(company.company || '')}</h2>
          <p class="mon-co-header__posting">
            ${icon('briefcase', 13)} ${escapeHtml(company.postingTitle || 'OJT Placement')}
          </p>
          <p class="mon-co-header__location">
            ${icon('mapPin', 13)} ${escapeHtml(company.companyAddress || 'No address specified')}
          </p>
        </div>
      </div>

      <div class="mon-co-stats">
        <div class="mon-co-stat-box">
          <span class="mon-co-stat-val" style="color:${THEME.primary}">${company.activeCount || students.length}</span>
          <span class="mon-co-stat-lbl">Active Trainees</span>
        </div>
        <div class="mon-co-stat-sep"></div>
        <div class="mon-co-stat-box">
          <span class="mon-co-stat-val" style="color:${avgPct >= 60 ? THEME.emerald : THEME.amber}">${avgPct}%</span>
          <span class="mon-co-stat-lbl">Avg. Completion</span>
        </div>
        ${hasFlagged ? `
          <div class="mon-co-stat-sep"></div>
          <div class="mon-co-stat-box">
            <span class="mon-co-stat-val" style="color:${THEME.rose}">
              ${students.filter(s => s.status === 'flagged').length}
            </span>
            <span class="mon-co-stat-lbl">Flagged Issues</span>
          </div>
        ` : ''}
      </div>
    </div>

    <!-- ── Two Column Map & Roster Layout ── -->
    <div class="mon-split-layout">

      <!-- LEFT: Leaflet Map Frame -->
      <div class="mon-split-main">
        <div class="mon-panel">
          <div class="mon-panel__header">
            <div class="mon-panel__title-wrap">
              <span class="mon-panel__icon" style="background:${THEME.primaryBg};color:${THEME.primary}">${icon('map', 14)}</span>
              <span class="mon-panel__title">Live Geofence Map</span>
            </div>
            <span class="mon-panel__badge">${students.filter(s => s.lastSeen?.lat).length} Located</span>
          </div>

          <div class="mon-map-container" id="mon-map"></div>

          <!-- Clean Map Legend -->
          <div class="mon-map-legend">
            <div class="mon-legend-item">
              <span class="mon-legend-marker mon-legend-marker--building"></span> Host Site
            </div>
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.emerald}"></span> On Track (&ge;60%)
            </div>
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.amber}"></span> In Progress (&lt;60%)
            </div>
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.rose}"></span> Flagged Geofence
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT: Trainee Roster -->
      <div class="mon-split-side">
        <div class="mon-panel mon-panel--scrollable">
          <div class="mon-panel__header">
            <div class="mon-panel__title-wrap">
              <span class="mon-panel__icon" style="background:${THEME.emeraldBg};color:${THEME.emerald}">${icon('users', 14)}</span>
              <span class="mon-panel__title">Assigned Trainees</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${students.length ? `
                <button type="button" class="btn btn--outline btn--xs tr2-btn-sky" id="mon-co-add-hours-btn" style="gap:4px;font-size:0.74rem;font-weight:700;padding:4px 10px;" title="Credit coordinator hours to trainees at this company">
                  ${icon('award', 12)} Add Site Hours
                </button>
              ` : ''}
              <span class="mon-panel__badge">${students.length}</span>
            </div>
          </div>

          <div class="mon-roster-list">
            ${students.length
              ? students.map(s => traineeCardRow(s)).join('')
              : `
                <div class="tr2-empty" style="padding:var(--space-8) var(--space-4)">
                  <div class="tr2-empty__icon">${icon('users', 28)}</div>
                  <p>No active trainees at this location.</p>
                </div>
              `}
          </div>
        </div>
      </div>

    </div>
  `;

  view.querySelector('#mon-back-overview').addEventListener('click', () => {
    renderOverview(container, allCompanies);
  });

  const coAddHoursBtn = view.querySelector('#mon-co-add-hours-btn');
  if (coAddHoursBtn) {
    coAddHoursBtn.addEventListener('click', () => {
      openMonitoringSupervisorHours({
        triggerBtn: coAddHoursBtn,
        mode: 'batch',
        company,
        siteStudents: students,
        onAfterSave: async () => {
          const refreshed = await reloadMonitoringCompanies();
          const updatedCo = refreshed.find(c => String(c.postingId) === String(company.postingId)) || company;
          openCompanyDetail(container, updatedCo);
        },
      });
    });
  }

  view.querySelectorAll('.mon-roster-item').forEach(row => {
    row.addEventListener('click', () => {
      const sid = parseInt(row.dataset.sid);
      const student = students.find(s => s.id === sid);
      if (student) openStudentDetail(container, company, student);
    });
  });

  requestAnimationFrame(() => initCompanyMap(container, company));
}

/* ── Trainee Roster Item ── */
function traineeCardRow(s) {
  const pct     = Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100));
  const isFlag  = s.status === 'flagged';
  const clr     = isFlag ? THEME.rose : pct >= 60 ? THEME.emerald : THEME.amber;
  const hasGps  = s.lastSeen?.lat && s.lastSeen?.lng;

  return `
    <div class="mon-roster-item ${isFlag ? 'mon-roster-item--flagged' : ''}" data-sid="${s.id}">
      <div class="mon-roster-avatar" style="background:${clr}15;color:${clr}">
        ${escapeHtml(s.initials || s.name?.[0] || 'S')}
      </div>

      <div class="mon-roster-body">
        <div class="mon-roster-top">
          <span class="mon-roster-name">${escapeHtml(s.name || 'Student')}</span>
          <span class="mon-roster-pct" style="color:${clr}">${pct}%</span>
        </div>

        <div class="mon-roster-sub">
          ${escapeHtml(s.course || 'Degree Program')}
          ${s.studentId ? ` &middot; ${escapeHtml(s.studentId)}` : ''}
        </div>

        <!-- Progress track -->
        <div class="mon-track mon-track--sm">
          <div class="mon-track__fill" style="width:${pct}%;background:${clr}"></div>
        </div>

        <div class="mon-roster-footer">
          <span class="mon-roster-hrs">${fmtHours(s.completedHours || 0)} / ${fmtHours(s.requiredHours || 0)} hrs</span>
          ${hasGps
            ? `<span class="mon-gps-badge mon-gps-badge--active">${icon('mapPin', 9)} GPS Logged</span>`
            : `<span class="mon-gps-badge mon-gps-badge--none">${icon('mapPin', 9)} No GPS</span>`}
        </div>

        ${isFlag ? `
          <div class="mon-roster-flag-msg">
            ${icon('alertTriangle', 10)} Flagged log requires review
          </div>
        ` : ''}
      </div>

      <div class="mon-roster-chevron">
        ${icon('chevronRight', 14)}
      </div>
    </div>
  `;
}

/* ── Initialize Company Leaflet Map ── */
function initCompanyMap(container, company) {
  const L = window.L;
  const el = container.querySelector('#mon-map');
  if (!L || !el) return;

  destroyMap();

  const centerLat = company.lat || 10.3157;
  const centerLng = company.lng || 123.8854;

  mapInstance = L.map('mon-map', {
    zoomControl: true,
    attributionControl: false,
    scrollWheelZoom: false,
  }).setView([centerLat, centerLng], 15);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
  }).addTo(mapInstance);

  markersLayer = L.layerGroup().addTo(mapInstance);
  logsLayer    = L.layerGroup().addTo(mapInstance);

  const coords = [];

  // Host site pin
  if (company.lat && company.lng) {
    coords.push([company.lat, company.lng]);
    L.marker([company.lat, company.lng], {
      icon: buildingPin(company.company?.[0] || 'C'),
      zIndexOffset: 300,
    })
      .addTo(markersLayer)
      .bindPopup(`
        <div class="mon-popup">
          <div class="mon-popup__title">${escapeHtml(company.company)}</div>
          <div class="mon-popup__sub">${escapeHtml(company.companyAddress || 'Host Training Site')}</div>
        </div>
      `)
      .openPopup();
  }

  // Student pins
  (company.students || []).forEach(s => {
    if (!s.lastSeen?.lat || !s.lastSeen?.lng) return;
    coords.push([s.lastSeen.lat, s.lastSeen.lng]);

    const pct      = Math.min(100, Math.round(((s.completedHours || 0) / (s.requiredHours || 1)) * 100));
    const isFlag   = s.status === 'flagged';
    const pinColor = isFlag ? THEME.rose : pct >= 60 ? THEME.emerald : THEME.amber;

    L.marker([s.lastSeen.lat, s.lastSeen.lng], {
      icon: studentPin(s.initials || 'S', pinColor),
    })
      .addTo(markersLayer)
      .bindPopup(`
        <div class="mon-popup">
          <div class="mon-popup__title">${escapeHtml(s.name)}</div>
          <div class="mon-popup__sub">${escapeHtml(s.course || '')}</div>
          <div class="mon-popup__prog">Progress: <strong style="color:${pinColor}">${s.completedHours}/${s.requiredHours} hrs (${pct}%)</strong></div>
          <div class="mon-popup__time">Last check-in: ${escapeHtml(s.lastSeen.time || 'On record')}</div>
        </div>
      `);
  });

  if (coords.length > 1) {
    try {
      mapInstance.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 16 });
    } catch (_) {}
  }

  resizeHandler = () => {
    if (mapInstance) mapInstance.invalidateSize();
  };
  window.addEventListener('resize', resizeHandler);

  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 100);
  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 300);
  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 600);
}

/* ══════════════════════════════════════
   VIEW 3 — Student Detail (GPS Logs & Map)
══════════════════════════════════════ */
async function openStudentDetail(container, company, student) {
  const view    = vr(container);
  const pct     = Math.min(100, Math.round(((student.completedHours || 0) / (student.requiredHours || 1)) * 100));
  const isFlag  = student.status === 'flagged';
  const fillClr = isFlag ? THEME.rose : pct >= 60 ? THEME.emerald : THEME.amber;

  // Circular progress ring calculations
  const r = 26, circ = 2 * Math.PI * r;
  const ringDash = ((100 - pct) / 100) * circ;

  view.innerHTML = `
    <!-- ── Breadcrumb Navigation ── -->
    <div class="mon-nav-bar">
      <button class="mon-back-link" id="mon-back-company">
        ${icon('arrowLeft', 14)} Back to ${escapeHtml(company.company || 'Site')}
      </button>
      <span class="mon-nav-sep">/</span>
      <span class="mon-nav-current">${escapeHtml(student.name || 'Student')}</span>
    </div>

    <!-- ── Student Executive Hero Banner ── -->
    <div class="mon-student-header">
      <div class="mon-student-header__profile">
        <div class="mon-student-avatar" style="background:${fillClr}15;color:${fillClr}">
          ${escapeHtml(student.initials || student.name?.[0] || 'S')}
        </div>
        <div class="mon-student-header__info">
          <div class="mon-student-header__badges">
            <span class="mon-status-pill ${isFlag ? 'mon-pill--red' : 'mon-pill--green'}">
              ${icon(isFlag ? 'alertTriangle' : 'checkCircle', 11)}
              ${isFlag ? 'Needs Attention' : 'Active Training'}
            </span>
            <span class="mon-company-tag">${icon('building', 11)} ${escapeHtml(company.company || '')}</span>
          </div>
          <h2 class="mon-student-header__name">${escapeHtml(student.name || '')}</h2>
          <p class="mon-student-header__course">
            ${escapeHtml(student.course || 'Degree Program')}
            ${student.studentId ? ` &middot; Student ID: ${escapeHtml(student.studentId)}` : ''}
          </p>
        </div>
      </div>

      <div class="mon-student-progress-card">
        <div class="mon-ring-wrapper">
          <svg class="mon-svg-ring" width="68" height="68" viewBox="0 0 68 68">
            <circle cx="34" cy="34" r="${r}" fill="none" stroke="${fillClr}18" stroke-width="6"/>
            <circle cx="34" cy="34" r="${r}" fill="none" stroke="${fillClr}" stroke-width="6"
              stroke-linecap="round"
              stroke-dasharray="${circ}"
              stroke-dashoffset="${ringDash}"
              transform="rotate(-90 34 34)"/>
          </svg>
          <div class="mon-ring-data">
            <span class="mon-ring-num" style="color:${fillClr}">${pct}%</span>
          </div>
        </div>
        <div class="mon-student-hrs-summary">
          <div class="mon-hrs-val">${fmtHours(student.completedHours || 0)} / ${fmtHours(student.requiredHours || 0)}</div>
          <div class="mon-hrs-lbl">Total Hours Rendered</div>
        </div>
      </div>
    </div>

    <!-- ── Two Column GPS Map & Time Log Timeline ── -->
    <div class="mon-split-layout">

      <!-- LEFT: GPS Map -->
      <div class="mon-split-main">
        <div class="mon-panel">
          <div class="mon-panel__header">
            <div class="mon-panel__title-wrap">
              <span class="mon-panel__icon" style="background:${THEME.primaryBg};color:${THEME.primary}">${icon('mapPin', 14)}</span>
              <span class="mon-panel__title">GPS Geofence History</span>
            </div>
          </div>

          <div class="mon-map-container" id="mon-map"></div>

          <div class="mon-map-legend">
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.emerald}"></span> Valid Check-in
            </div>
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.rose}"></span> Invalid / Out of Range
            </div>
            <div class="mon-legend-item">
              <span class="mon-legend-dot" style="background:${THEME.amber}"></span> Check-out Location
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT: Time Log History -->
      <div class="mon-split-side">
        <div class="mon-panel mon-panel--scrollable">
          <div class="mon-panel__header" id="logs-head" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div class="mon-panel__title-wrap" style="flex-wrap:wrap;">
              <span class="mon-panel__icon" style="background:${THEME.primaryBg};color:${THEME.primary}">${icon('clock', 14)}</span>
              <span class="mon-panel__title">Time Log Records</span>
              <span class="mon-panel__meta-pill" id="mon-logs-meta" style="display:none;"></span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn--outline btn--xs tr2-btn-sky" id="mon-student-add-hours-btn" style="gap:5px;font-size:0.75rem;font-weight:700;display:inline-flex;align-items:center;cursor:pointer;" title="Credit coordinator hours (events, seminars) for this trainee">
                ${icon('award', 12)} Add Hours
              </button>
              <button type="button" class="btn btn--outline btn--xs" id="mon-print-dtr-btn" style="gap:5px;font-size:0.75rem;font-weight:700;display:inline-flex;align-items:center;cursor:pointer;">
                ${icon('printer', 12)} Print DTR
              </button>
            </div>
          </div>

          <div id="mon-logs-body" class="mon-logs-body">
            ${[1, 2, 3].map(() => `<div class="skeleton" style="height:72px;border-radius:var(--radius-lg);margin-bottom:8px"></div>`).join('')}
          </div>
        </div>
      </div>

    </div>
  `;

  view.querySelector('#mon-back-company').addEventListener('click', () => {
    openCompanyDetail(container, company);
  });

  const stuAddHoursBtn = view.querySelector('#mon-student-add-hours-btn');
  if (stuAddHoursBtn) {
    stuAddHoursBtn.addEventListener('click', () => {
      openMonitoringSupervisorHours({
        triggerBtn: stuAddHoursBtn,
        mode: 'single',
        student,
        company,
        onAfterSave: async () => {
          const refreshed = await reloadMonitoringCompanies();
          const updatedCo = refreshed.find(c => String(c.postingId) === String(company.postingId)) || company;
          const updatedStu = (updatedCo.students || []).find(s => Number(s.id) === Number(student.id)) || student;
          openStudentDetail(container, updatedCo, updatedStu);
        },
      });
    });
  }

  initLogMap(container, company);

  try {
    let logs = null;
    try {
      const res = await apiGet(`/supervisor/monitoring/student/${student.id}/logs`);
      if (res && Array.isArray(res.data)) logs = res.data;
    } catch (_) {}
    if (!logs) logs = await apiFetch(`monitoring/student/${student.id}/logs`);

    const logList = Array.isArray(logs) ? logs : [];
    renderLogMarkers(company, student, logList);
    renderLogsPanel(container, logList);

    view.querySelector('#mon-print-dtr-btn')?.addEventListener('click', () => {
      let svUser = {};
      try { svUser = getState('user') || {}; } catch {}

      const studentData = {
        name: student.name || 'Student Trainee',
        student_id: student.studentId || ('CHMSU-' + (student.id || '')),
        program: student.course || student.program || 'Bachelor of Science in Information Technology',
        section: student.section || 'A',
        year_level: student.year || '4th Year',
        campus: student.campus || 'Alijis Campus, Bacolod City',
      };

      const companyData = {
        name: company.company || company.name || 'Host Training Establishment',
        department: student.department || 'OJT Training Division',
        supervisor_name: company.supervisor || 'Host Company Supervisor',
        supervisor_title: 'Internship Supervisor / Mentor',
      };

      const coordinatorData = {
        name: svUser.name || 'Prof. Mariene Labrador',
        title: svUser.role || 'OJT Academic Coordinator',
        college: 'College of Computer Studies',
        department: svUser.department || 'Department of Information Technology',
      };

      const deploymentData = {
        required_hours: student.requiredHours || 600,
        start_date: student.startDate || '',
      };

      openDtrPrintModal({
        student: studentData,
        company: companyData,
        coordinator: coordinatorData,
        deployment: deploymentData,
        logs: logList,
        progress: {
          completedHours: student.completedHours,
          requiredHours: student.requiredHours,
        },
        role: 'supervisor',
      });
    });
  } catch (err) {
    const body = container.querySelector('#mon-logs-body');
    if (body) {
      body.innerHTML = `
        <div class="tr2-empty" style="padding:var(--space-6) var(--space-4)">
          <div class="tr2-empty__icon">${icon('alertTriangle', 24)}</div>
          <p>Failed to load time log entries.</p>
        </div>`;
    }
  }
}

/* ── Init Log Map ── */
function initLogMap(container, company) {
  const L = window.L;
  const el = container.querySelector('#mon-map');
  if (!L || !el) return;

  destroyMap();

  const centerLat = company?.lat ? parseFloat(company.lat) : 10.6765;
  const centerLng = company?.lng ? parseFloat(company.lng) : 122.9509;

  mapInstance = L.map('mon-map', {
    zoomControl: true,
    attributionControl: false,
    scrollWheelZoom: false,
  }).setView([centerLat, centerLng], 15);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
  }).addTo(mapInstance);

  markersLayer = L.layerGroup().addTo(mapInstance);
  logsLayer    = L.layerGroup().addTo(mapInstance);

  // If host site coordinates exist, plot company marker and 50m geofence radius
  if (company?.lat && company?.lng) {
    const cLat = parseFloat(company.lat);
    const cLng = parseFloat(company.lng);

    L.circle([cLat, cLng], {
      radius: 50,
      color: THEME.emerald,
      fillColor: THEME.emerald,
      fillOpacity: 0.12,
      weight: 2,
      dashArray: '6 6',
    }).addTo(markersLayer).bindPopup(`
      <div class="mon-popup">
        <div class="mon-popup__badge" style="background:${THEME.emeraldBg};color:${THEME.emerald}">Verified Geofence</div>
        <div class="mon-popup__title">${escapeHtml(company.company || 'Host Training Site')}</div>
        <div class="mon-popup__sub">50-meter valid check-in radius</div>
      </div>
    `);

    L.marker([cLat, cLng], {
      icon: buildingPin(company.company?.[0] || 'C'),
      zIndexOffset: 400,
    }).addTo(markersLayer).bindPopup(`
      <div class="mon-popup">
        <div class="mon-popup__badge" style="background:${THEME.primaryBg};color:${THEME.primary}">Host Training Site</div>
        <div class="mon-popup__title">${escapeHtml(company.company || 'Site Location')}</div>
        <div class="mon-popup__sub">${escapeHtml(company.companyAddress || '')}</div>
      </div>
    `);
  }

  resizeHandler = () => {
    if (mapInstance) mapInstance.invalidateSize();
  };
  window.addEventListener('resize', resizeHandler);

  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 100);
  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 300);
  setTimeout(() => mapInstance && mapInstance.invalidateSize(), 600);
}

/* ── Render Log GPS Pins on Map ── */
function renderLogMarkers(company, student, logs) {
  const L = window.L;
  if (!L || !logsLayer) return;

  logsLayer.clearLayers();
  activeStudentMarkers = {};

  const coords = [];
  if (company?.lat && company?.lng) {
    coords.push([parseFloat(company.lat), parseFloat(company.lng)]);
  }

  logs.forEach((log, idx) => {
    const num     = idx + 1;
    const isValid = log.distanceMeters != null ? Number(log.distanceMeters) <= 50 : (log.locationValidity !== 'Too Far' && log.locationValidity !== 'not_valid');
    const inLat   = log.inLat != null ? parseFloat(log.inLat) : null;
    const inLon   = log.inLon != null ? parseFloat(log.inLon) : null;
    const outLat  = log.outLat != null ? parseFloat(log.outLat) : null;
    const outLon  = log.outLon != null ? parseFloat(log.outLon) : null;

    let inMarker = null;
    let outMarker = null;

    // Check-in marker
    if (inLat && inLon && !isNaN(inLat) && !isNaN(inLon)) {
      const clr = isValid ? THEME.emerald : THEME.rose;
      coords.push([inLat, inLon]);

      inMarker = L.marker([inLat, inLon], { icon: logPin('IN', num, clr) })
        .addTo(logsLayer)
        .bindPopup(`
          <div class="mon-popup">
            <div class="mon-popup__badge" style="background:${clr}15;color:${clr}">Check-in #${num}</div>
            <div class="mon-popup__title">${escapeHtml(log.date || '')} &middot; ${escapeHtml(log.timeIn || '')}</div>
            <div class="mon-popup__status" style="color:${clr}">
              ${isValid ? `&check; Within site geofence (${log.distanceMeters || 0}m)` : `&excl; Out of geofence range (${log.distanceMeters || 0}m)`}
            </div>
            ${log.task ? `<div class="mon-popup__sub" style="margin-top:6px;font-size:11px;color:#475569;">${escapeHtml(truncate(log.task, 80))}</div>` : ''}
          </div>
        `);
    }

    // Check-out marker
    if (outLat && outLon && !isNaN(outLat) && !isNaN(outLon)) {
      coords.push([outLat, outLon]);
      outMarker = L.marker([outLat, outLon], { icon: logPin('OUT', num, THEME.amber) })
        .addTo(logsLayer)
        .bindPopup(`
          <div class="mon-popup">
            <div class="mon-popup__badge" style="background:${THEME.amberBg};color:${THEME.amber}">Check-out #${num}</div>
            <div class="mon-popup__title">${escapeHtml(log.date || '')} &middot; ${escapeHtml(log.timeOut || '—')}</div>
            <div class="mon-popup__sub">Duration: <strong>${log.hours || 0} hrs</strong></div>
          </div>
        `);

      // Connection line between check-in and check-out
      if (inLat && inLon && !isNaN(inLat) && !isNaN(inLon)) {
        L.polyline([[inLat, inLon], [outLat, outLon]], {
          color: '#64748B',
          weight: 2,
          opacity: 0.6,
          dashArray: '4 4',
        }).addTo(logsLayer);
      }
    }

    if (inMarker || outMarker) {
      activeStudentMarkers[log.id] = { inMarker, outMarker, log };
    }
  });

  if (coords.length > 0 && mapInstance) {
    try {
      mapInstance.fitBounds(L.latLngBounds(coords), { padding: [50, 50], maxZoom: 16 });
    } catch (_) {}
  }
}

/**
 * Off-Site Attendance Proof Modal (Academic Coordinator / Supervisor View)
 */
function openSupervisorProofModal(log) {
  const existing = document.getElementById('sup-proof-modal-overlay');
  if (existing) existing.remove();

  const bd = document.createElement('div');
  bd.id = 'sup-proof-modal-overlay';
  bd.className = 'modal-backdrop modal-backdrop--visible';
  bd.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(4px);
    z-index: 99999; display: flex; align-items: center; justify-content: center;
    padding: 20px; box-sizing: border-box; animation: fadeIn 0.15s ease-out;
  `;

  const isPending = (log.approvalStatus || '') === 'pending_company';
  const isApproved = (log.approvalStatus || '') === 'approved';
  const isRej = (log.approvalStatus || '') === 'rejected';

  const badgeHtml = isPending
    ? `<span style="background:#FFFBEB;color:#B45309;border:1px solid #FDE68A;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;">Pending Company Review</span>`
    : isApproved
    ? `<span style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;">Approved by Company</span>`
    : `<span style="background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;">Rejected</span>`;

  const imgUrl = log.proofImage ? storageUrl(log.proofImage) : null;
  const directUrl = log.proofImage ? directStorageUrl(log.proofImage) : null;

  bd.innerHTML = `
    <div class="modal modal--visible" style="max-width:480px;width:100%;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
      <div class="modal__header" style="padding:16px 20px;border-bottom:1px solid var(--border-light,#E2E8F0);display:flex;align-items:center;justify-content:space-between;background:#FAFBFD;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="width:34px;height:34px;border-radius:8px;background:rgba(217,119,6,0.12);color:#D97706;display:flex;align-items:center;justify-content:center;">
            ${icon('camera', 18)}
          </div>
          <div>
            <h3 style="margin:0;font-size:0.95rem;font-weight:800;color:var(--text-primary);">Off-Site Attendance Evidence</h3>
            <p style="margin:0;font-size:0.72rem;color:var(--text-secondary);">${escapeHtml(log.dayLabel || log.date)} &bull; ${log.distanceMeters ?? '?'}m from site</p>
          </div>
        </div>
        <button type="button" id="sup-proof-close" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:6px;border-radius:6px;">
          ${icon('x', 18)}
        </button>
      </div>
      <div class="modal__body" style="padding:18px 20px;max-height:75vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span style="font-size:12px;font-weight:600;color:var(--text-secondary);">Company Review Status:</span>
          ${badgeHtml}
        </div>
        <div style="padding:10px 12px;background:#F8FAFC;border:1px solid var(--border-light,#E2E8F0);border-radius:8px;margin-bottom:12px;font-size:12px;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span style="color:var(--text-secondary);">Hours Claimed:</span>
            <span style="font-weight:700;">${log.hours || 0} hrs ${isPending ? '<span style="color:#B45309;">(In Escrow)</span>' : ''}</span>
          </div>
          ${log.approvedAt ? `<div style="font-size:11px;color:#047857;margin-top:2px;">Approved on ${escapeHtml(log.approvedAt)}</div>` : ''}
          ${isRej && log.rejectionReason ? `<div style="font-size:11px;color:#B91C1C;margin-top:2px;"><b>Rejection Note:</b> ${escapeHtml(log.rejectionReason)}</div>` : ''}
        </div>
        <div style="margin-bottom:12px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:4px;">Student's Written Reason</div>
          <div style="padding:10px 12px;background:#fff;border:1px solid var(--border-light,#E2E8F0);border-radius:8px;font-size:12px;line-height:1.5;">
            ${escapeHtml(log.outOfRangeReason || 'No reason specified.')}
          </div>
        </div>
        <div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-tertiary);margin-bottom:6px;">Live Camera Photo Proof</div>
          ${imgUrl ? `
            <div class="js-sup-proof-box" style="text-align:center;background:#0F172A;border-radius:8px;padding:8px;min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;">
              <a href="${escapeHtml(imgUrl)}" target="_blank" title="Click to view full image" class="js-sup-proof-link" style="display:block;width:100%;">
                <img src="${escapeHtml(imgUrl)}" alt="Live Proof" class="js-sup-proof-img" data-direct="${escapeHtml(directUrl || '')}" style="max-width:100%;max-height:260px;border-radius:6px;object-fit:contain;display:block;margin:0 auto;" />
              </a>
              <div class="js-sup-proof-fallback" style="display:none;padding:14px;color:#CBD5E1;font-size:11px;flex-direction:column;align-items:center;gap:6px;">
                <span style="color:#FCA5A5;font-weight:600;">Image proof preview unavailable</span>
                ${directUrl ? `<a href="${escapeHtml(directUrl)}" target="_blank" style="color:#60A5FA;text-decoration:underline;font-size:11px;">Open full image directly ↗</a>` : ''}
              </div>
              <div class="js-sup-proof-caption" style="font-size:10px;color:#94A3B8;margin-top:6px;">Click photo to open full resolution in new tab</div>
            </div>
          ` : `
            <div style="padding:20px;text-align:center;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px;color:var(--text-tertiary);font-size:12px;">
              No image attached.
            </div>
          `}
        </div>
      </div>
      <div class="modal__footer" style="padding:12px 20px;border-top:1px solid var(--border-light,#E2E8F0);background:#FAFBFD;text-align:right;">
        <button type="button" class="btn btn--outline btn--sm" id="sup-proof-done">Close</button>
      </div>
    </div>
  `;

  document.body.appendChild(bd);

  const proofImg = bd.querySelector('.js-sup-proof-img');
  if (proofImg) {
    proofImg.addEventListener('error', function() {
      const direct = this.dataset.direct;
      if (direct && !this.dataset.retried && this.src !== direct) {
        this.dataset.retried = '1';
        this.src = direct;
        const link = this.closest('.js-sup-proof-box')?.querySelector('.js-sup-proof-link');
        if (link) link.href = direct;
      } else {
        this.style.display = 'none';
        const box = this.closest('.js-sup-proof-box');
        if (box) {
          const fb = box.querySelector('.js-sup-proof-fallback');
          if (fb) fb.style.display = 'flex';
          const caption = box.querySelector('.js-sup-proof-caption');
          if (caption) caption.style.display = 'none';
        }
      }
    });
  }
  const close = () => bd.remove();
  bd.querySelector('#sup-proof-close')?.addEventListener('click', close);
  bd.querySelector('#sup-proof-done')?.addEventListener('click', close);
  bd.addEventListener('click', e => { if (e.target === bd) close(); });
}



/* ── Render Logs Timeline Panel ── */
function renderLogsPanel(container, logs) {
  const body   = container.querySelector('#mon-logs-body');
  const metaEl = container.querySelector('#mon-logs-meta');
  if (!body) return;

  const totalHrs     = logs.reduce((a, l) => {
    const isApp = (l.approvalStatus ?? 'approved') === 'approved';
    return a + (isApp ? (l.hoursCredited ?? l.hours ?? 0) : 0);
  }, 0).toFixed(1);
  const invalidCount = logs.filter(l => (l.distanceMeters != null ? Number(l.distanceMeters) > 50 : (l.locationValidity === 'Too Far' || l.locationValidity === 'not_valid'))).length;

  if (metaEl) {
    metaEl.style.display = 'inline-flex';
    metaEl.innerHTML = `
      ${logs.length} logs &middot; ${totalHrs} hrs
      ${invalidCount > 0 ? `<span class="mon-meta-alert">&middot; ${invalidCount} flagged</span>` : ''}
    `;
  }

  if (!logs.length) {
    body.innerHTML = `
      <div class="tr2-empty" style="padding:var(--space-8) var(--space-4)">
        <div class="tr2-empty__icon">${icon('clock', 28)}</div>
        <p>No time log records found for this student.</p>
      </div>`;
    return;
  }

  body.innerHTML = `
    <div style="padding: 8px 12px; margin-bottom: 8px; border-radius: var(--radius-md); background: rgba(0, 89, 48, 0.05); color: #005930; font-size: 11px; display: flex; align-items: center; gap: 6px;">
      ${icon('info', 12)} Click any log below to inspect its GPS location on the map
    </div>
    <div class="mon-timeline">
      ${logs.map((log, idx) => {
        const isExemption = Boolean(log.hasGeofenceExemption);
        const isPending = (log.approvalStatus || '') === 'pending_company';
        const isRejected = (log.approvalStatus || '') === 'rejected';
        const isApprovedExemption = (log.approvalStatus || '') === 'approved' && isExemption;
        const isInvalid = !isApprovedExemption && (log.distanceMeters != null ? Number(log.distanceMeters) > 50 : (log.locationValidity === 'Too Far' || log.locationValidity === 'not_valid'));

        let statusPillHtml = '';
        if (log.status === 'absent') {
          statusPillHtml = `<span class="mon-status-pill" style="background:#FEF2F2;color:#DC2626;border:1px solid #FECACA;font-weight:700;">Absent</span>`;
        } else if (log.status === 'half_day_am') {
          statusPillHtml = `<span class="mon-status-pill" style="background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;font-weight:700;">Half Day (AM)</span>`;
        } else if (log.status === 'half_day_pm') {
          statusPillHtml = `<span class="mon-status-pill" style="background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;font-weight:700;">Half Day (PM)</span>`;
        } else if (log.status === 'excused') {
          statusPillHtml = `<span class="mon-status-pill" style="background:#F1F5F9;color:#475569;border:1px solid #E2E8F0;font-weight:700;" title="${escapeHtml(log.outOfRangeReason || 'Absence excused')}">Excused</span>`;
        } else if (log.isTimeoutIneligible) {
          statusPillHtml = `<span class="mon-status-pill" style="background:#FEF2F2;color:#991B1B;border:1px solid #FCA5A5;font-weight:700;">Unlogged Exit</span>`;
        } else if (isPending) {
          statusPillHtml = `<span class="mon-status-pill mon-badge--amber" style="background:#FFFBEB;color:#B45309;border:1px solid #FDE68A;">Pending Co. Review</span>`;
        } else if (isRejected) {
          statusPillHtml = `<span class="mon-status-pill" style="background:#FEF2F2;color:#DC2626;border:1px solid #FECACA;">Rejected</span>`;
        } else if (isApprovedExemption) {
          statusPillHtml = `<span class="mon-status-pill mon-badge--green">Approved Exemption</span>`;
        } else {
          const statusCls = log.status === 'approved' ? 'mon-badge--green'
            : log.status === 'pending' ? 'mon-badge--amber' : 'mon-badge--neutral';
          statusPillHtml = `<span class="mon-status-pill ${statusCls}">${escapeHtml(log.status || 'recorded')}</span>`;
        }

        let hrsChipHtml = '';
        if (log.isTimeoutIneligible) {
          const otVal = Number(log.overtimeHours || 0);
          const reg = Number((log.regularHours > 0 ? log.regularHours : (log.hours - otVal)) || 0);
          const cred = Number(log.hoursCredited || 0);
          const credOt = log.overtimeStatus === 'approved' ? otVal : 0;
          const pendingReg = Math.max(0, reg - Math.max(0, cred - credOt));
          const otNote = otVal > 0 ? ` + ${otVal.toFixed(1)}h OT (${log.overtimeStatus || 'pending'})` : '';
          hrsChipHtml = `<span class="mon-time-chip" style="color:#DC2626;font-weight:700;">${cred.toFixed(1)}h (${pendingReg.toFixed(1)}h Ineligible${otNote})</span>`;
        } else if (log.status === 'absent' || log.status === 'excused') {
          hrsChipHtml = `<span class="mon-time-chip" style="color:var(--text-tertiary);font-weight:600;">0 hrs</span>`;
        } else if (isPending) {
          const otVal = Number(log.overtimeHours || 0);
          const reg = Number((log.regularHours > 0 ? log.regularHours : (log.hours - otVal)) || 0).toFixed(1);
          hrsChipHtml = otVal > 0
            ? `<span class="mon-time-chip" style="color:#B45309;font-weight:700;">${reg}h (Escrow) + ${otVal.toFixed(1)}h OT</span>`
            : `<span class="mon-time-chip" style="color:#B45309;font-weight:700;">${reg}h (Escrow)</span>`;
        } else if (isRejected) {
          const cred = Number(log.hoursCredited || 0);
          hrsChipHtml = cred > 0
            ? `<span class="mon-time-chip" style="color:#DC2626;">${cred.toFixed(1)}h (PM Rejected)</span>`
            : `<span class="mon-time-chip" style="color:#DC2626;text-decoration:line-through;">${log.hours || 0}h</span>`;
        } else if (log.overtimeHours > 0) {
          const reg = Number((log.regularHours > 0 ? log.regularHours : (log.hours - log.overtimeHours)) || 0).toFixed(1);
          const ot = Number(log.overtimeHours).toFixed(1);
          if (log.overtimeStatus === 'approved') {
            hrsChipHtml = `<span class="mon-time-chip mon-time-chip--hrs" style="color:#166534;font-weight:700;">${(Number(reg)+Number(ot)).toFixed(1)}h (${reg}h + ${ot}h OT)</span>`;
          } else if (log.overtimeStatus === 'rejected') {
            hrsChipHtml = `<span class="mon-time-chip mon-time-chip--hrs">${reg}h (${ot}h OT Declined)</span>`;
          } else {
            hrsChipHtml = `<span class="mon-time-chip mon-time-chip--hrs" style="color:#B45309;font-weight:700;">${reg}h (+${ot}h OT Escrow)</span>`;
          }
        } else {
          hrsChipHtml = `<span class="mon-time-chip mon-time-chip--hrs">${log.hoursCredited ?? log.hours ?? 0} hrs</span>`;
        }

        let geoLineHtml = '';
        if (isExemption) {
          geoLineHtml = `
            <div class="mon-geo-status" style="background:rgba(217,119,6,0.08);color:#B45309;padding:4px 8px;border-radius:6px;margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span style="display:inline-flex;align-items:center;gap:4px;">${icon('camera', 11)} Off-Site Proof &bull; ${log.distanceMeters ?? '?'}m</span>
              ${log.proofImage ? `<button type="button" class="btn btn--xs btn--ghost js-view-sup-proof" data-log-id="${log.id}" style="padding:1px 6px;font-size:10px;color:#B45309;font-weight:700;display:inline-flex;align-items:center;gap:3px;cursor:pointer;">${icon('eye', 10)} View Photo</button>` : ''}
            </div>
            ${log.outOfRangeReason ? `<div style="font-size:10px;color:var(--text-secondary);margin-top:3px;font-style:italic;">Reason: "${escapeHtml(log.outOfRangeReason)}"</div>` : ''}
          `;
        } else {
          geoLineHtml = `
            <div class="mon-geo-status ${isInvalid ? 'mon-geo-status--bad' : 'mon-geo-status--good'}">
              ${icon(isInvalid ? 'alertTriangle' : 'checkCircle', 10)}
              <span>${isInvalid ? `Out of range (${log.distanceMeters ?? '?'}m from site)` : `Valid location (${log.distanceMeters ?? 0}m from site)`}</span>
            </div>
          `;
        }

        return `
          <div class="mon-timeline-card ${isInvalid ? 'mon-timeline-card--warn' : ''}" data-log-id="${log.id}">
            <div class="mon-timeline-num">${idx + 1}</div>
            <div class="mon-timeline-body">
              <div class="mon-timeline-top">
                <span class="mon-timeline-date">${escapeHtml(log.dayLabel || log.date || 'Log Entry')}</span>
                ${statusPillHtml}
              </div>

              <div class="mon-timeline-chips">
                <span class="mon-time-chip">${icon('logIn', 10)} ${escapeHtml(log.timeIn || '—')}</span>
                <span class="mon-time-chip">${icon('logOut', 10)} ${escapeHtml(log.timeOut || '—')}${log.autoAfternoonTimeout ? ' (Auto)' : ''}</span>
                ${hrsChipHtml}
              </div>

              ${log.task ? `
                <div class="mon-timeline-task" title="${escapeHtml(log.task)}">
                  ${escapeHtml(truncate(log.task, 70))}
                </div>
              ` : ''}

              ${geoLineHtml}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  // Supervisor View Photo listener
  body.querySelectorAll('.js-view-sup-proof').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const logId = parseInt(btn.dataset.logId, 10);
      const log = logs.find(l => l.id === logId);
      if (log) openSupervisorProofModal(log);
    });
  });

  // Interactive timeline cards click to locate on map
  body.querySelectorAll('.mon-timeline-card').forEach(card => {
    card.addEventListener('click', () => {
      body.querySelectorAll('.mon-timeline-card').forEach(c => c.classList.remove('mon-timeline-card--active'));
      card.classList.add('mon-timeline-card--active');

      const logId = parseInt(card.dataset.logId);
      const entry = activeStudentMarkers[logId];

      if (entry && mapInstance) {
        if (entry.inMarker && entry.outMarker) {
          mapInstance.fitBounds(window.L.latLngBounds([
            entry.inMarker.getLatLng(),
            entry.outMarker.getLatLng()
          ]), { padding: [80, 80], maxZoom: 18 });
          entry.inMarker.openPopup();
        } else if (entry.inMarker) {
          mapInstance.setView(entry.inMarker.getLatLng(), 17);
          entry.inMarker.openPopup();
        } else if (entry.outMarker) {
          mapInstance.setView(entry.outMarker.getLatLng(), 17);
          entry.outMarker.openPopup();
        }
      }
    });
  });
}

/* ══════════════════════════════════════
   LEAFLET MARKER GENERATORS
══════════════════════════════════════ */
function buildingPin(letter) {
  return window.L.divIcon({
    className: 'mon-map-div-icon',
    html: `
      <div style="width:36px;height:36px;border-radius:10px;background:#005930;border:2.5px solid #ffffff;
        box-shadow:0 3px 10px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;
        color:#ffffff;font-size:14px;font-weight:800;font-family:inherit;">
        ${escapeHtml(letter || 'C')}
      </div>
    `,
    iconSize:   [36, 36],
    iconAnchor: [18, 18],
    popupAnchor:[0, -20],
  });
}

function studentPin(initials, color) {
  return window.L.divIcon({
    className: 'mon-map-div-icon',
    html: `
      <div style="width:30px;height:30px;border-radius:50%;background:${color};border:2.5px solid #ffffff;
        box-shadow:0 3px 8px rgba(0,0,0,0.2);display:flex;align-items:center;justify-content:center;
        color:#ffffff;font-size:9px;font-weight:800;font-family:inherit;">
        ${escapeHtml(initials || 'S')}
      </div>
    `,
    iconSize:   [30, 30],
    iconAnchor: [15, 15],
    popupAnchor:[0, -18],
  });
}

function logPin(type, num, color) {
  return window.L.divIcon({
    className: 'mon-map-div-icon',
    html: `
      <div style="position:relative;">
        <div style="width:26px;height:26px;border-radius:50%;background:${color};border:2px solid #ffffff;
          box-shadow:0 2px 8px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:center;
          color:#ffffff;font-size:8px;font-weight:800;font-family:inherit;">
          ${escapeHtml(type)}
        </div>
        <div style="position:absolute;top:-6px;right:-6px;width:15px;height:15px;border-radius:50%;
          background:#1E293B;color:#ffffff;font-size:7px;font-weight:800;display:flex;align-items:center;
          justify-content:center;border:1px solid #ffffff;">
          ${num}
        </div>
      </div>
    `,
    iconSize:   [26, 26],
    iconAnchor: [13, 13],
    popupAnchor:[0, -16],
  });
}

/* ── Utilities ── */
function truncate(str, len) {
  return str && str.length > len ? str.slice(0, len) + '\u2026' : (str || '');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
