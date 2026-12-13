/**
 * CHMSU HireMe — My Portfolio (Dynamic, DB-backed)
 * Sections: About (bio, experience, education, skills) | Resume | Projects | Achievements
 */
import { icon } from '../components/icons.js';
import { apiGet, apiPost, apiPut, apiDelete, apiUpload, storageUrl } from '../api/client.js';
import { getState, setState } from '../store.js';
import {
  SKILL_CATEGORIES,
  SKILL_TAXONOMY,
  normalizeSkill,
  searchSkills,
  getSkillsGroupedByCategory,
  getSkillsForCourse,
} from '@shared/skills-taxonomy.js';
import {
  CHMSU_CAMPUSES,
  REGIONAL_SCHOOLS,
  DEGREE_ACRONYM_MAP,
  HONORS_PRESETS,
  GPA_PRESETS,
  ROLE_SUGGESTIONS_BY_TYPE,
  PARTNER_COMPANIES_FALLBACK,
  BULLET_STARTERS,
  MONTHS,
  parseMonthYear,
  formatMonthYear,
  calcDuration,
  toggleBulletInText,
} from '@shared/portfolio-form-presets.js';

/* ─── palette for skills / experience types ─── */
const typeColor = { OJT: 'accent', Freelance: 'success', Volunteer: 'warning', 'Full-time': 'info', 'Part-time': 'neutral' };
const achColor  = { academic: 'accent', certification: 'info', competition: 'warning', professional: 'success' };
const projectGradients = [
  'linear-gradient(135deg,#005930,#10B981)',
  'linear-gradient(135deg,#4A6CF7,#6D8DFF)',
  'linear-gradient(135deg,#8B5CF6,#A78BFA)',
  'linear-gradient(135deg,#F59E0B,#FCD34D)',
  'linear-gradient(135deg,#0D9488,#14B8A6)',
  'linear-gradient(135deg,#EC4899,#F472B6)',
];

const PROJECT_CATEGORIES = [
  { id: 'Academic Capstone', label: 'Academic Capstone' },
  { id: 'Internship / OJT',  label: 'Internship / OJT Deliverable' },
  { id: 'Client / Freelance', label: 'Client / Freelance' },
  { id: 'Hackathon / Competition', label: 'Hackathon / Competition' },
  { id: 'Personal / Open Source', label: 'Personal / Open Source' },
  { id: 'Research / Publication', label: 'Research / Publication' },
];

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getProjectCatIcon(cat, size = 30) {
  const map = {
    'Academic Capstone': 'graduationCap',
    'Internship / OJT': 'briefcase',
    'Client / Freelance': 'handshake',
    'Hackathon / Competition': 'trophy',
    'Personal / Open Source': 'rocket',
    'Research / Publication': 'flaskConical',
  };
  return icon(map[cat] || 'folderOpen', size);
}

const PROJECT_ROLES = [
  'Full-Stack Developer',
  'Frontend Developer',
  'Backend / API Engineer',
  'Lead Architect',
  'UI/UX Designer',
  'Mobile App Developer',
  'DevOps / Cloud Engineer',
  'Project Manager / Scrum Master',
  'Solo Developer',
];

const QUICK_STACK = [
  'React', 'Vue.js', 'Next.js', 'Laravel', 'PHP', 'Node.js',
  'Tailwind CSS', 'Bootstrap', 'Python', 'MySQL', 'PostgreSQL',
  'Firebase', 'Supabase', 'Flutter', 'Docker', 'AWS', 'Git'
];

const ACH_CATEGORIES = [
  { id: 'certification', label: 'Professional Certification', color: 'info' },
  { id: 'academic',      label: 'Academic Honor & Award',    color: 'accent' },
  { id: 'competition',   label: 'Competition & Hackathon',    color: 'warning' },
  { id: 'professional',  label: 'Professional & Leadership',  color: 'success' },
];

const AWARD_LEVELS = [
  'International Distinction',
  'National Level',
  'Regional / Provincial',
  'University / Campus Honor',
  'College / Departmental Award',
  '1st Place / Champion',
  'Top Finalist / Runner-Up',
  'Dean’s Lister / Academic Honors',
];

/* ─── shared state ─── */
let P = {}; // profile
let EDU = [], EXP = [], SKL = [], PRJ = [], ACH = [];
let REQS = []; // assigned OJT requirements
let activeOjt = null; // active OJT deployment info
let storeUser = {}; // authenticated user info from store
let currentTab = 'about';
let tabContent;
let isPeerView = false;

export function getReqItemName(it) {
  if (!it) return '';
  if (typeof it === 'string') return it.trim();
  return (it.name || it.title || it.label || it.document || '').trim();
}

/* ══════════════════════════════════════════════════
   MODAL HELPER
   ══════════════════════════════════════════════════ */
function openModal({ title, body, onSave, onMount }) {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title">${title}</h3>
        <button class="modal-close btn btn--icon" aria-label="Close">${icon('x', 18)}</button>
      </div>
      <form id="portfolio-modal-form" class="modal-body" novalidate>
        ${body}
        <div class="modal-footer">
          <button type="button" class="btn btn--ghost modal-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn--primary" id="modal-save-btn">Save Changes</button>
        </div>
      </form>
    </div>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.modal-box')?.classList.add('modal-box--visible'));
  if (typeof onMount === 'function') onMount(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').onclick = close;
  overlay.querySelector('.modal-cancel-btn').onclick = close;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  overlay.querySelector('#portfolio-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = overlay.querySelector('#modal-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      await onSave(new FormData(e.target), overlay);
      close();
    } catch (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';
      const errEl = overlay.querySelector('.modal-error');
      if (errEl) errEl.textContent = err.message || 'Save failed. Try again.';
    }
  });
}

function formVal(form, name) {
  const el = form.get(name);
  return el ? el.toString().trim() : '';
}

/* ══════════════════════════════════════════════════
   CONFIRM DELETE
   ══════════════════════════════════════════════════ */
function confirmDelete(message, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box modal-box--sm" role="dialog">
      <div class="modal-header"><h3 class="modal-title">Confirm Delete</h3></div>
      <div class="modal-body"><p>${message}</p>
        <p class="modal-error" style="color:var(--color-danger);margin-top:4px;"></p>
      </div>
      <div class="modal-footer">
        <button class="btn btn--ghost cancel-btn">Cancel</button>
        <button class="btn btn--danger confirm-btn">Delete</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.modal-box')?.classList.add('modal-box--visible'));
  overlay.querySelector('.cancel-btn').onclick = () => overlay.remove();
  overlay.querySelector('.confirm-btn').onclick = async () => {
    overlay.querySelector('.confirm-btn').disabled = true;
    await onConfirm();
    overlay.remove();
  };
}

/* ══════════════════════════════════════════════════
   RENDER HELPERS
   ══════════════════════════════════════════════════ */
function emptyState(msg) {
  return `<div class="empty-state">${icon('inbox', 32)}<p class="text-secondary mt-2">${msg}</p></div>`;
}

/* ── Update every avatar element in the shell (sidebar + navbar) ── */
function syncAvatarEverywhere(url) {
  const photoUrl = storageUrl(url);
  const user = getState('user') || {};
  const initials = String(user.initials || 'U').replace(/'/g, '');
  const imgHtml = photoUrl
    ? `<img src="${photoUrl}" alt="Profile" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.onerror=null;this.parentElement.textContent='${initials}';">`
    : initials;
  document.querySelectorAll('[data-user-avatar]').forEach(el => { el.innerHTML = imgHtml; });
  setState('user.avatar', photoUrl || null);
  // Persist so next full page load shows the image too
  try {
    const cached = JSON.parse(localStorage.getItem('hireme_user') || '{}');
    cached.avatar_url = photoUrl || null;
    localStorage.setItem('hireme_user', JSON.stringify(cached));
  } catch (_) {}
}

function renderProfileLinks() {
  const linksEl = document.getElementById('profile-links');
  if (!linksEl) return;
  const links = [];
  if (P.github_url)   links.push(`<a class="profile-link" href="https://${P.github_url}" target="_blank" rel="noopener">${icon('github',12)} GitHub</a>`);
  if (P.linkedin_url) links.push(`<a class="profile-link" href="https://${P.linkedin_url}" target="_blank" rel="noopener">${icon('linkedin',12)} LinkedIn</a>`);
  if (P.portfolio_url)links.push(`<a class="profile-link" href="https://${P.portfolio_url}" target="_blank" rel="noopener">${icon('externalLink',12)} Portfolio</a>`);
  if (P.requirements_drive_url) links.push(`<a class="profile-link profile-link--drive" href="${P.requirements_drive_url}" target="_blank" rel="noopener" style="color:#0284c7;border-color:rgba(2,132,199,0.3);background:rgba(2,132,199,0.06);font-weight:600;">${icon('folder',12)} Requirements Drive</a>`);
  linksEl.innerHTML = links.join('');
}

/* ══════════════════════════════════════════════════
   ABOUT TAB
   ══════════════════════════════════════════════════ */
function renderAbout() {
  const user = getState('user') || storeUser || {};
  const activeReq = Array.isArray(REQS) && REQS.length ? REQS[0] : null;
  const reqStatus = activeReq?.status;
  const statusBadge = reqStatus === 'verified'
    ? `<span class="badge badge--success" style="font-weight:700;font-size:0.72rem;padding:2px 8px;">${icon('checkCircle', 11)} Verified</span>`
    : reqStatus === 'submitted'
    ? `<span class="badge badge--info" style="font-weight:700;font-size:0.72rem;padding:2px 8px;">${icon('clock', 11)} Under Review</span>`
    : reqStatus === 'needs_revision'
    ? `<span class="badge badge--error" style="font-weight:700;font-size:0.72rem;padding:2px 8px;">${icon('alertTriangle', 11)} Revision Requested</span>`
    : activeReq
    ? `<span class="badge badge--warning" style="font-weight:700;font-size:0.72rem;padding:2px 8px;">${icon('clock', 11)} Pending</span>`
    : '';

  const formattedDueDate = (() => {
    if (!activeReq?.due_date) return '';
    try {
      const d = new Date(activeReq.due_date);
      if (isNaN(d.getTime())) return activeReq.due_date;
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (_) {
      return activeReq.due_date;
    }
  })();

  tabContent.innerHTML = `
    <div class="animate-fade-in-up">

      <!-- Bio / Contact -->
      <div class="profile-section">
        <div class="profile-section__header">
          <h3 class="profile-section__title">${icon('user', 20)} About Me</h3>
          ${isPeerView ? '' : `<button class="btn btn--secondary btn--sm" id="edit-about-btn">${icon('edit', 14)} Edit</button>`}
        </div>
        <p class="profile-section__bio">${P.bio || (isPeerView ? '<span class="text-tertiary">No bio provided.</span>' : '<span class="text-tertiary">No bio yet. Click Edit to add one.</span>')}</p>
        <div class="profile-contact-grid mt-2">
          ${P.phone       ? `<span class="contact-chip">${icon('phone', 13)} ${P.phone}</span>` : ''}
          ${P.location    ? `<span class="contact-chip">${icon('mapPin', 13)} ${P.location}</span>` : ''}
          ${P.github_url  ? `<a class="contact-chip contact-chip--link" href="https://${P.github_url}" target="_blank" rel="noopener">${icon('github', 13)} ${P.github_url}</a>` : ''}
          ${P.linkedin_url? `<a class="contact-chip contact-chip--link" href="https://${P.linkedin_url}" target="_blank" rel="noopener">${icon('linkedin', 13)} ${P.linkedin_url}</a>` : ''}
          ${P.portfolio_url?`<a class="contact-chip contact-chip--link" href="https://${P.portfolio_url}" target="_blank" rel="noopener">${icon('externalLink', 13)} ${P.portfolio_url}</a>` : ''}
          ${(!isPeerView && P.requirements_drive_url)?`<a class="contact-chip contact-chip--link" href="${P.requirements_drive_url}" target="_blank" rel="noopener" style="color:#0284c7;border-color:rgba(2,132,199,0.3);background:rgba(2,132,199,0.06);font-weight:600;">${icon('folder', 13)} OJT Requirements Drive</a>` : ''}
        </div>
      </div>

      <!-- OJT Requirements Section (Rich Checklist & Guidance or Unassigned State) -->
      ${isPeerView ? '' : (activeReq ? `
      <div class="profile-section portfolio-reqs-section" style="padding:18px 22px;border:1px solid ${reqStatus === 'needs_revision' ? 'rgba(239,68,68,0.3)' : reqStatus === 'verified' ? 'rgba(16,185,129,0.3)' : reqStatus === 'submitted' ? 'rgba(2,132,199,0.3)' : 'rgba(245,158,11,0.3)'};background:${reqStatus === 'needs_revision' ? 'rgba(239,68,68,0.02)' : reqStatus === 'verified' ? 'rgba(16,185,129,0.02)' : reqStatus === 'submitted' ? 'rgba(2,132,199,0.02)' : 'rgba(245,158,11,0.02)'};border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,0.02);">
        <div class="portfolio-reqs-header">
          <div class="portfolio-reqs-info">
            <div class="portfolio-reqs-icon" style="width:38px;height:38px;border-radius:10px;background:${reqStatus === 'verified' ? 'rgba(16,185,129,0.14)' : reqStatus === 'needs_revision' ? 'rgba(239,68,68,0.14)' : reqStatus === 'submitted' ? 'rgba(2,132,199,0.14)' : 'rgba(245,158,11,0.14)'};color:${reqStatus === 'verified' ? '#10b981' : reqStatus === 'needs_revision' ? '#ef4444' : reqStatus === 'submitted' ? '#0284c7' : '#d97706'};display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px;">
              ${icon(reqStatus === 'verified' ? 'checkCircle' : reqStatus === 'needs_revision' ? 'alertTriangle' : 'folder', 18)}
            </div>
            <div class="portfolio-reqs-text">
              <div class="portfolio-reqs-title-row">
                <h4 class="portfolio-reqs-title">${activeReq.title || 'Pre-Deployment OJT Document Packet'}</h4>
                ${statusBadge}
              </div>
              <p class="portfolio-reqs-meta">
                ${activeReq?.supervisor?.name ? `Assigned by <strong>${activeReq.supervisor.name}</strong> (OJT Coordinator)` : 'Assigned Requirements Packet'}
                ${formattedDueDate ? ` &middot; Due Date: <strong>${formattedDueDate}</strong>` : ''}
              </p>
            </div>
          </div>
          <div class="portfolio-reqs-actions" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${activeReq?.master_drive_url ? `
              <a href="${activeReq.master_drive_url}" target="_blank" rel="noopener" class="btn btn--outline btn--sm" style="font-size:0.78rem;padding:5px 10px;display:inline-flex;align-items:center;gap:5px;color:#0284c7;border-color:rgba(2,132,199,0.4);">
                ${icon('folder', 13)} <span>Class Drive</span>
              </a>
            ` : ''}
            ${P.requirements_drive_url ? `
              <a href="${P.requirements_drive_url}" target="_blank" rel="noopener" class="btn btn--secondary btn--sm" style="font-size:0.8rem;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('externalLink', 13)} <span>My Subfolder</span>
              </a>
              <button class="btn btn--secondary btn--sm" id="edit-drive-btn" style="font-size:0.8rem;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('edit', 13)} <span>Update Subfolder Link</span>
              </button>
            ` : `
              <button class="btn btn--primary btn--sm" id="edit-drive-btn" style="font-size:0.82rem;padding:6px 14px;display:inline-flex;align-items:center;gap:6px;font-weight:600;">
                ${icon('uploadCloud', 14)} <span>Submit Subfolder Link</span>
              </button>
            `}
          </div>
        </div>

        ${activeReq?.instructions ? `
          <div style="margin-top:12px;padding:8px 12px;background:rgba(2,132,199,0.05);border-left:3px solid #0284c7;border-radius:6px;font-size:0.8rem;color:var(--text-secondary);line-height:1.45;">
            <strong style="color:var(--text-primary);">${icon('info', 13)} Coordinator Instructions:</strong> ${activeReq.instructions}
          </div>
        ` : ''}

        ${(reqStatus === 'needs_revision' && activeReq?.supervisor_remarks) ? `
          <div style="margin-top:12px;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;display:flex;align-items:flex-start;gap:10px;font-size:0.82rem;color:#b91c1c;line-height:1.45;">
            <span style="flex-shrink:0;margin-top:2px;">${icon('alertTriangle', 15)}</span>
            <div><strong>Coordinator Feedback:</strong> ${activeReq.supervisor_remarks}</div>
          </div>
        ` : ''}

        <!-- Required Documents Checklist -->
        ${Array.isArray(activeReq?.items) && activeReq.items.length ? (() => {
          const approvedItemsCount = activeReq.items.filter(it => it.status === 'approved').length;
          const totalItemsCount = activeReq.items.length;
          return `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
              <span style="font-size:0.75rem;font-weight:700;color:var(--text-tertiary);text-transform:uppercase;letter-spacing:0.04em;">
                Required Documents Checklist (${approvedItemsCount} / ${totalItemsCount} Verified)
              </span>
              <span style="font-size:0.74rem;color:${reqStatus === 'verified' ? '#10b981' : '#0284c7'};font-weight:600;display:inline-flex;align-items:center;gap:4px;">
                ${reqStatus === 'verified' ? `${icon('check', 13)} All Documents Approved` : 'Upload inside your Master Drive subfolder'}
              </span>
            </div>

            <div class="portfolio-reqs-checklist" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(min(100%, 250px), 1fr));gap:8px;">
              ${activeReq.items.map((item) => {
                const itemName = getReqItemName(item);
                if (!itemName) return '';
                const isApproved = item.status === 'approved';
                const isRevision = item.status === 'needs_revision';
                return `
                  <div style="display:flex;flex-direction:column;gap:4px;padding:8px 12px;border-radius:8px;background:var(--bg-surface);border:1px solid ${isApproved ? 'rgba(16,185,129,0.35)' : isRevision ? 'rgba(239,68,68,0.35)' : 'var(--border-subtle)'};font-size:0.8rem;transition:border-color 0.15s ease;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                        <span style="width:20px;height:20px;border-radius:6px;background:${isApproved ? 'rgba(16,185,129,0.12)' : isRevision ? 'rgba(239,68,68,0.12)' : 'rgba(2,132,199,0.1)'};color:${isApproved ? '#10b981' : isRevision ? '#dc2626' : '#0284c7'};display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                          ${icon(isApproved ? 'checkCircle' : isRevision ? 'alertTriangle' : 'fileText', 12)}
                        </span>
                        <span style="font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(itemName)}">${escapeHtml(itemName)}</span>
                      </div>
                      <span style="font-size:0.68rem;padding:2px 6px;border-radius:4px;background:${isApproved ? 'rgba(16,185,129,0.1)' : isRevision ? '#fee2e2' : 'rgba(0,89,48,0.08)'};color:${isApproved ? '#10b981' : isRevision ? '#b91c1c' : '#005930'};font-weight:700;flex-shrink:0;">
                        ${isApproved ? 'Approved ✓' : isRevision ? 'Revision ⚠' : 'Required'}
                      </span>
                    </div>
                    ${(isRevision && item.remarks) ? `
                      <div style="margin-top:2px;padding:4px 8px;background:#fef2f2;border-radius:4px;border-left:2.5px solid #dc2626;font-size:0.72rem;color:#991b1b;line-height:1.35;">
                        <strong>Feedback:</strong> "${escapeHtml(item.remarks)}"
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          `;
        })() : ''}

        ${P.requirements_drive_url ? `
          <div style="margin-top:12px;padding:8px 12px;background:var(--bg-surface);border:1px solid rgba(2,132,199,0.2);border-radius:8px;display:flex;align-items:center;gap:8px;font-size:0.8rem;">
            <span style="color:#0284c7;display:inline-flex;flex-shrink:0;">${icon('folder', 14)}</span>
            <span style="color:var(--text-tertiary);flex-shrink:0;font-weight:600;">Submitted Drive:</span>
            <a href="${P.requirements_drive_url}" target="_blank" rel="noopener" style="color:var(--color-primary,#0284c7);text-decoration:none;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;" title="${P.requirements_drive_url}">
              ${P.requirements_drive_url}
            </a>
          </div>
        ` : ''}
      </div>
      ` : `
      <!-- OJT Requirements Section (Unassigned State) -->
      <div class="profile-section portfolio-reqs-section portfolio-reqs-section--unassigned" style="padding:18px 22px;border:1px dashed var(--border-subtle);background:var(--bg-surface);border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,0.02);">
        <div class="portfolio-reqs-header">
          <div class="portfolio-reqs-info">
            <div class="portfolio-reqs-icon" style="width:38px;height:38px;border-radius:10px;background:rgba(100,116,139,0.1);color:#64748b;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px;">
              ${icon('folder', 18)}
            </div>
            <div class="portfolio-reqs-text">
              <div class="portfolio-reqs-title-row">
                <h4 class="portfolio-reqs-title">Pre-Deployment OJT Document Packet</h4>
                <span class="badge" style="background:rgba(100,116,139,0.12);color:#475569;font-weight:700;font-size:0.72rem;padding:2px 8px;">Not Assigned</span>
              </div>
              <p class="portfolio-reqs-meta">
                No pre-deployment requirements have been assigned to your account yet. Your designated OJT Coordinator will assign your required document packet prior to company deployment.
              </p>
            </div>
          </div>
          <div class="portfolio-reqs-actions">
            ${P.requirements_drive_url ? `
              <a href="${P.requirements_drive_url}" target="_blank" rel="noopener" class="btn btn--secondary btn--sm" style="font-size:0.8rem;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('externalLink', 13)} <span>Open Folder</span>
              </a>
              <button class="btn btn--secondary btn--sm" id="edit-drive-btn" style="font-size:0.8rem;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('edit', 13)} <span>Update Drive Link</span>
              </button>
            ` : `
              <button class="btn btn--secondary btn--sm" id="edit-drive-btn" style="font-size:0.8rem;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('uploadCloud', 13)} <span>Pre-link Drive Folder</span>
              </button>
            `}
          </div>
        </div>
        ${P.requirements_drive_url ? `
          <div style="margin-top:12px;padding:8px 12px;background:var(--bg-surface);border:1px solid rgba(2,132,199,0.2);border-radius:8px;display:flex;align-items:center;gap:8px;font-size:0.8rem;">
            <span style="color:#0284c7;display:inline-flex;flex-shrink:0;">${icon('folder', 14)}</span>
            <span style="color:var(--text-tertiary);flex-shrink:0;font-weight:600;">Linked Drive:</span>
            <a href="${P.requirements_drive_url}" target="_blank" rel="noopener" style="color:var(--color-primary,#0284c7);text-decoration:none;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;" title="${P.requirements_drive_url}">
              ${P.requirements_drive_url}
            </a>
          </div>
        ` : ''}
      </div>
      `)}

      <!-- Experience -->
      <div class="profile-section">
        <div class="profile-section__header">
          <h3 class="profile-section__title">${icon('briefcase', 20)} Experience</h3>
          ${isPeerView ? '' : `<button class="btn btn--secondary btn--sm" id="add-exp-btn">${icon('plus', 14)} Add</button>`}
        </div>
        <div id="exp-list">
          ${(() => {
            const ojtCard = activeOjt ? `
              <div class="profile-timeline-item profile-timeline-item--pinned">
                <div class="profile-timeline-item__dot profile-timeline-item__dot--active" style="position:relative;"></div>
                <div class="profile-timeline-item__content">
                  <div class="profile-timeline-item__header">
                    <div>
                      <h4 class="profile-timeline-item__title">${activeOjt.position || 'OJT Trainee'}</h4>
                      <p class="profile-timeline-item__subtitle">
                        ${activeOjt.company}
                        ${activeOjt.department ? `<span style="color:var(--text-tertiary)"> &middot; ${activeOjt.department}</span>` : ''}
                        &nbsp;<span class="badge badge--accent">OJT</span>
                      </p>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
                      ${activeOjt.start_date ? `<span class="profile-timeline-item__date">${activeOjt.start_date} &ndash; Present</span>` : ''}
                      <span class="badge" style="background:linear-gradient(135deg,#4A6CF7,#6D8DFF);color:#fff;font-size:.68rem;padding:2px 10px;border-radius:999px;font-weight:700;letter-spacing:.04em;display:inline-flex;align-items:center;gap:4px;">${icon('circleDot', 10)} Active</span>
                    </div>
                  </div>
                  <p class="profile-timeline-item__desc" style="color:var(--text-tertiary);font-size:.82rem;">
                    ${[activeOjt.duration, activeOjt.location].filter(Boolean).join(' &nbsp;&middot;&nbsp; ')}
                  </p>
                  <p style="font-size:.78rem;color:var(--text-tertiary);margin-top:4px;">This card is automatically generated from your accepted OJT placement.</p>
                </div>
              </div>` : '';
            const expCards = EXP.length === 0 && !activeOjt
              ? emptyState('No experience entries yet.')
              : EXP.map(exp => `
            <div class="profile-timeline-item" data-id="${exp.id}">
              <div class="profile-timeline-item__dot ${exp.is_current ? 'profile-timeline-item__dot--active' : ''}"></div>
              <div class="profile-timeline-item__content">
                <div class="profile-timeline-item__header">
                  <div>
                    <h4 class="profile-timeline-item__title">${exp.role}</h4>
                    <p class="profile-timeline-item__subtitle">${exp.company} · <span class="badge badge--${typeColor[exp.type] || 'neutral'}">${exp.type}</span></p>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <span class="profile-timeline-item__date">${exp.period}</span>
                    ${isPeerView ? '' : `
                      <button class="btn btn--icon btn--xs edit-exp-btn" data-id="${exp.id}" title="Edit">${icon('edit', 13)}</button>
                      <button class="btn btn--icon btn--xs btn--danger-ghost del-exp-btn" data-id="${exp.id}" title="Delete">${icon('trash', 13)}</button>
                    `}
                  </div>
                </div>
                <p class="profile-timeline-item__desc">${exp.description || ''}</p>
                <div class="profile-timeline-item__skills">
                  ${(exp.skills || []).map(s => `<span class="skill-tag">${s}</span>`).join('')}
                </div>
              </div>
            </div>`).join('');
            return ojtCard + expCards;
          })()}
        </div>
      </div>

      <!-- Education -->
      <div class="profile-section">
        <div class="profile-section__header">
          <h3 class="profile-section__title">${icon('bookOpen', 20)} Education</h3>
          ${isPeerView ? '' : `<button class="btn btn--secondary btn--sm" id="add-edu-btn">${icon('plus', 14)} Add</button>`}
        </div>
        <div id="edu-list">
          ${(() => {
            const isAlumni = P.is_alumni || P.status === 'alumni' || P.role === 'graduate' || user?.is_alumni || user?.status === 'alumni' || user?.rawRole === 'graduate' || P.year_level === 'Graduated';
            const hasChmsu = P.program || P.campus || P.batch;
            const chmsuCard = hasChmsu ? `
              <div class="profile-timeline-item profile-timeline-item--pinned">
                <div class="profile-timeline-item__dot ${isAlumni ? '' : 'profile-timeline-item__dot--active'}"></div>
                <div class="profile-timeline-item__content">
                  <div class="profile-timeline-item__header">
                    <div>
                      <h4 class="profile-timeline-item__title">Carlos Hilado Memorial State University</h4>
                      <p class="profile-timeline-item__subtitle">
                        ${[P.program, P.campus].filter(Boolean).join(' &mdash; ')}
                        ${P.section ? `<span style="color:var(--text-tertiary);font-size:0.8rem;margin-left:6px;">Section ${P.section}</span>` : ''}
                      </p>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
                      ${P.batch ? `<span class="profile-timeline-item__date">${isAlumni ? 'Batch' : 'S.Y.'} ${P.batch}</span>` : ''}
                      ${P.year_level ? `<span class="badge badge--accent" style="font-size:0.68rem;padding:2px 10px;">${P.year_level}</span>` : ''}
                      ${isAlumni
                        ? `<span class="badge badge--success" style="font-size:0.68rem;padding:2px 10px;border-radius:999px;font-weight:700;letter-spacing:0.04em;">${icon('award', 11)} Graduated / Alumni</span>`
                        : `<span class="badge badge--info" style="font-size:0.68rem;padding:2px 10px;border-radius:999px;background:linear-gradient(135deg,#4A6CF7,#6D8DFF);color:#fff;font-weight:700;letter-spacing:0.04em;">Currently Enrolled</span>`
                      }
                    </div>
                  </div>
                </div>
              </div>` : '';
            const userEdu = EDU.length === 0 && !hasChmsu
              ? emptyState('No education entries yet.')
              : EDU.map(edu => `
                <div class="profile-timeline-item" data-id="${edu.id}">
                  <div class="profile-timeline-item__dot ${edu.is_current ? 'profile-timeline-item__dot--active' : ''}"></div>
                  <div class="profile-timeline-item__content">
                    <div class="profile-timeline-item__header">
                      <div>
                        <h4 class="profile-timeline-item__title">${edu.school}</h4>
                        <p class="profile-timeline-item__subtitle">${edu.degree}</p>
                      </div>
                      <div style="display:flex;gap:6px;align-items:center;">
                        <span class="profile-timeline-item__date">${edu.period}</span>
                        ${isPeerView ? '' : `
                          <button class="btn btn--icon btn--xs edit-edu-btn" data-id="${edu.id}" title="Edit">${icon('edit', 13)}</button>
                          <button class="btn btn--icon btn--xs btn--danger-ghost del-edu-btn" data-id="${edu.id}" title="Delete">${icon('trash', 13)}</button>
                        `}
                      </div>
                    </div>
                    ${edu.description ? `<p class="profile-timeline-item__desc">${edu.description}</p>` : ''}
                    ${edu.gpa ? `<span class="text-xs text-secondary">GPA: ${edu.gpa}</span>` : ''}
                  </div>
                </div>`).join('');
            return chmsuCard + userEdu;
          })()}
        </div>
      </div>

      <!-- Skills -->
      <div class="profile-section profile-section--skills">
        <div class="skills-header">
          <div class="skills-header__left">
            <div class="skills-header__icon-box">
              ${icon('zap', 20)}
            </div>
            <div>
              <div class="skills-header__title-row">
                <h3 class="skills-header__title">Skills & Proficiencies</h3>
                ${SKL.length > 0 ? `<span class="skills-header__total-badge">${SKL.length}</span>` : ''}
              </div>
              <p class="skills-header__subtitle">Technical competencies and self-assessed proficiency ratings</p>
            </div>
          </div>
          ${isPeerView ? '' : `
          <button class="btn btn--primary btn--sm skills-header__add-btn" id="add-skill-btn">
            ${icon('plus', 14)} <span>Add Skill</span>
          </button>`}
        </div>

        ${!isPeerView ? (() => {
          const courseStr = P.program || P.course || P.graduate_course || user?.course || user?.program || EDU[0]?.degree || '';
          const { courseCode, skills: recSkills } = getSkillsForCourse(courseStr);
          const existingNames = new Set(SKL.map(s => (s.name || '').toLowerCase().trim()));
          const availableRecs = recSkills.filter(r => !existingNames.has(r.canonical.toLowerCase()));
          return `
            <div class="skills-quick-add-box" style="margin:0 0 14px;padding:12px 14px;border-radius:12px;border:1px solid rgba(0,89,48,0.18);background:rgba(0,89,48,0.035);">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:${availableRecs.length ? '8px' : '0'};">
                <div style="display:flex;align-items:center;gap:7px;">
                  <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:rgba(0,89,48,0.12);color:#005930;">${icon('sparkles', 13)}</span>
                  <span style="font-size:0.8rem;font-weight:700;color:var(--text-primary);">
                    Quick Add${courseCode ? ` &middot; <span style="color:#005930;">${courseCode}</span>` : ' Suggested Skills'}
                  </span>
                  <span style="font-size:0.72rem;color:var(--text-tertiary);">
                    ${availableRecs.length ? '1-click add at Intermediate level' : 'All recommended course skills added!'}
                  </span>
                </div>
                <button type="button" class="btn btn--ghost btn--xs" id="quick-add-browse-btn" style="font-size:0.73rem;color:#005930;font-weight:700;padding:3px 8px;">
                  Browse All &rarr;
                </button>
              </div>
              ${availableRecs.length ? `
                <div style="display:flex;flex-wrap:wrap;gap:6px;" id="skills-quick-add-chips">
                  ${availableRecs.map(r => `
                    <button
                      type="button"
                      class="js-quick-add-skill"
                      data-skill="${r.canonical}"
                      data-cat="${r.category}"
                      style="display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:999px;border:1px solid rgba(0,89,48,0.24);background:var(--bg-card,#fff);color:var(--text-primary);font-size:0.76rem;font-weight:600;cursor:pointer;transition:all 0.15s ease;"
                      onmouseover="this.style.borderColor='#005930';this.style.background='rgba(0,89,48,0.08)';this.style.color='#005930';"
                      onmouseout="this.style.borderColor='rgba(0,89,48,0.24)';this.style.background='var(--bg-card,#fff)';this.style.color='var(--text-primary)';"
                      title="Click to add ${r.canonical} immediately"
                    >
                      ${icon('plus', 11)}
                      <span>${r.canonical}</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          `;
        })() : ''}

        ${SKL.length === 0 ? `
          <div class="skills-empty-card">
            <div class="skills-empty-icon">
              ${icon('zap', 26)}
            </div>
            <h4 class="skills-empty-title">No skills added yet</h4>
            <p class="skills-empty-desc">${isPeerView ? 'No skills have been showcased on this profile yet.' : 'Highlight your programming languages, frameworks, and tools so employers can discover your strengths.'}</p>
            ${isPeerView ? '' : `<button class="btn btn--primary btn--sm" id="empty-add-skill-btn">${icon('plus', 14)} Add Your First Skill</button>`}
          </div>
        ` : `
          <!-- Top Stats Banner -->
          <div class="skills-stats-banner">
            <div class="skills-stat-pill skills-stat-pill--total">
              <span class="skills-stat-pill__dot"></span>
              <span class="skills-stat-pill__label">Total</span>
              <span class="skills-stat-pill__count">${SKL.length}</span>
            </div>
            ${(() => {
              const counts = { expert: 0, advanced: 0, intermediate: 0, beginner: 0 };
              SKL.forEach(s => {
                const k = skillLevelMeta(s.level).key;
                counts[k] = (counts[k] || 0) + 1;
              });
              return `
                ${counts.expert > 0 ? `
                  <div class="skills-stat-pill skills-stat-pill--expert">
                    <span class="skills-stat-pill__dot"></span>
                    <span class="skills-stat-pill__label">Expert</span>
                    <span class="skills-stat-pill__count">${counts.expert}</span>
                  </div>` : ''}
                ${counts.advanced > 0 ? `
                  <div class="skills-stat-pill skills-stat-pill--advanced">
                    <span class="skills-stat-pill__dot"></span>
                    <span class="skills-stat-pill__label">Advanced</span>
                    <span class="skills-stat-pill__count">${counts.advanced}</span>
                  </div>` : ''}
                ${counts.intermediate > 0 ? `
                  <div class="skills-stat-pill skills-stat-pill--intermediate">
                    <span class="skills-stat-pill__dot"></span>
                    <span class="skills-stat-pill__label">Intermediate</span>
                    <span class="skills-stat-pill__count">${counts.intermediate}</span>
                  </div>` : ''}
                ${counts.beginner > 0 ? `
                  <div class="skills-stat-pill skills-stat-pill--beginner">
                    <span class="skills-stat-pill__dot"></span>
                    <span class="skills-stat-pill__label">Beginner</span>
                    <span class="skills-stat-pill__count">${counts.beginner}</span>
                  </div>` : ''}
              `;
            })()}
          </div>

          <!-- Category Grid -->
          <div class="skills-categories-grid">
            ${(() => {
              const groups = {};
              SKL.forEach(s => {
                const cat = s.category || 'other';
                if (!groups[cat]) groups[cat] = [];
                groups[cat].push(s);
              });
              const presentCats = Object.keys(groups);
              const orderedCats = Object.keys(CATEGORY_META)
                .filter(c => groups[c]?.length)
                .concat(presentCats.filter(c => !CATEGORY_META[c]));

              return orderedCats.map(cat => {
                const meta = getCategoryMeta(cat);
                const items = groups[cat] || [];
                return `
                  <div class="skill-category-card" data-cat="${cat}">
                    <div class="skill-category-card__header">
                      <div class="skill-category-card__badge" style="background: ${meta.bg}; color: ${meta.color};">
                        <span class="skill-category-card__emoji" style="display:inline-flex;align-items:center;justify-content:center;">${meta.icon || icon('sparkles', 15)}</span>
                      </div>
                      <div class="skill-category-card__info">
                        <h4 class="skill-category-card__title">${meta.label}</h4>
                      </div>
                      <span class="skill-category-card__count">${items.length} ${items.length === 1 ? 'skill' : 'skills'}</span>
                    </div>
                    <div class="skill-category-card__list">
                      ${items.map(s => {
                        const lvl = skillLevelMeta(s.level);
                        return `
                          <div class="skill-item-card" data-id="${s.id}">
                            <div class="skill-item-card__main">
                              <span class="skill-item-card__name">${s.name}</span>
                              <div class="skill-level-badge skill-level-badge--${lvl.key}">
                                <span class="skill-level-badge__dot"></span>
                                <span class="skill-level-badge__text">${lvl.label}</span>
                                <span class="skill-level-meter" title="${lvl.label} (${lvl.value}%)">
                                  <span class="skill-meter-bar ${lvl.value >= 25 ? 'skill-meter-bar--active' : ''}"></span>
                                  <span class="skill-meter-bar ${lvl.value >= 50 ? 'skill-meter-bar--active' : ''}"></span>
                                  <span class="skill-meter-bar ${lvl.value >= 75 ? 'skill-meter-bar--active' : ''}"></span>
                                  <span class="skill-meter-bar ${lvl.value >= 100 ? 'skill-meter-bar--active' : ''}"></span>
                                </span>
                              </div>
                            </div>
                            ${isPeerView ? '' : `
                            <div class="skill-item-card__actions">
                              <button type="button" class="skill-action-btn edit-skill-btn" data-id="${s.id}" title="Edit ${s.name}">
                                ${icon('edit', 12)}
                              </button>
                              <button type="button" class="skill-action-btn skill-action-btn--del del-skill-btn" data-id="${s.id}" title="Delete ${s.name}">
                                ${icon('trash', 12)}
                              </button>
                            </div>`}
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('');
            })()}
          </div>
        `}
      </div>
    </div>`;

  if (!isPeerView) {
    // ── Bind about edit & requirements drive ──
    const editAboutBtn = tabContent.querySelector('#edit-about-btn');
    if (editAboutBtn) editAboutBtn.onclick = () => openEditAboutModal();
    tabContent.querySelectorAll('#edit-drive-btn, #empty-add-drive-btn').forEach(btn => {
      btn.onclick = () => openRequirementsDriveModal();
    });

    // ── Experience ──
    const addExpBtn = tabContent.querySelector('#add-exp-btn');
    if (addExpBtn) addExpBtn.onclick = () => openExpModal(null);
    tabContent.querySelectorAll('.edit-exp-btn').forEach(b => b.onclick = () => openExpModal(EXP.find(e => e.id == b.dataset.id)));
    tabContent.querySelectorAll('.del-exp-btn').forEach(b => b.onclick = () => confirmDelete('Delete this experience entry?', async () => {
      await apiDelete(`/student/experience/${b.dataset.id}`);
      EXP = EXP.filter(e => e.id != b.dataset.id);
      renderAbout();
    }));

    // ── Education ──
    const addEduBtn = tabContent.querySelector('#add-edu-btn');
    if (addEduBtn) addEduBtn.onclick = () => openEduModal(null);
    tabContent.querySelectorAll('.edit-edu-btn').forEach(b => b.onclick = () => openEduModal(EDU.find(e => e.id == b.dataset.id)));
    tabContent.querySelectorAll('.del-edu-btn').forEach(b => b.onclick = () => confirmDelete('Delete this education entry?', async () => {
      await apiDelete(`/student/education/${b.dataset.id}`);
      EDU = EDU.filter(e => e.id != b.dataset.id);
      renderAbout();
    }));

    // ── Skills ──
    tabContent.querySelectorAll('#add-skill-btn, #empty-add-skill-btn, #quick-add-browse-btn').forEach(b => {
      b.onclick = () => openSkillModal(null);
    });
    tabContent.querySelectorAll('.js-quick-add-skill').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        const skillName = btn.dataset.skill;
        const skillCat = btn.dataset.cat || 'other';
        btn.disabled = true;
        const origHtml = btn.innerHTML;
        btn.innerHTML = `${icon('clock', 11)} <span>Adding…</span>`;
        try {
          const payload = { name: skillName, level: 50, category: skillCat };
          const res = await apiPost('/student/skills', payload);
          const existingIdx = SKL.findIndex(s => (s.name || '').toLowerCase() === skillName.toLowerCase());
          if (existingIdx >= 0) {
            SKL[existingIdx] = { ...SKL[existingIdx], ...payload, id: res.id || SKL[existingIdx].id };
          } else {
            SKL.push({ ...payload, id: res.id, endorsed_count: 0 });
          }
          renderAbout();
        } catch (err) {
          btn.disabled = false;
          btn.innerHTML = origHtml;
          alert(err?.message || 'Unable to add skill right now.');
        }
      });
    });
    tabContent.querySelectorAll('.edit-skill-btn').forEach(b => b.onclick = () => openSkillModal(SKL.find(s => s.id == b.dataset.id)));
    tabContent.querySelectorAll('.del-skill-btn').forEach(b => b.onclick = () => confirmDelete('Delete this skill?', async () => {
      await apiDelete(`/student/skills/${b.dataset.id}`);
      SKL = SKL.filter(s => s.id != b.dataset.id);
      renderAbout();
    }));
  }
}

/* ── Shared inline styles for profile form modals ── */
function pfmStyles(extra = '') {
  return `
    .pfm-box { max-width:520px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; }
    .pfm-header { padding:18px 22px; border-bottom:1px solid var(--border-subtle); flex-shrink:0; display:flex; align-items:center; justify-content:space-between; }
    .pfm-header-left { display:flex; align-items:center; gap:14px; }
    .pfm-icon-box { width:40px; height:40px; border-radius:12px; flex-shrink:0; display:flex; align-items:center; justify-content:center; color:#fff; }
    .pfm-title { font-size:1rem; font-weight:700; color:var(--text-primary); margin:0; }
    .pfm-subtitle { font-size:.78rem; color:var(--text-tertiary); margin:2px 0 0; }
    .pfm-close-btn { width:34px; height:34px; border-radius:8px; display:flex; align-items:center; justify-content:center; background:var(--surface-hover); border:none; cursor:pointer; color:var(--text-secondary); flex-shrink:0; transition:background .15s,color .15s; }
    .pfm-close-btn:hover { background:var(--border-default); color:var(--text-primary); }
    .pfm-form-body { flex:1; overflow-y:auto; display:flex; flex-direction:column; }
    .pfm-form-body::-webkit-scrollbar { width:4px; }
    .pfm-form-body::-webkit-scrollbar-thumb { background:var(--border-default); border-radius:99px; }
    .pfm-section { padding:18px 22px; display:flex; flex-direction:column; gap:12px; }
    .pfm-section-label { display:flex; align-items:center; gap:6px; font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:.09em; color:var(--text-tertiary); }
    .pfm-divider { height:1px; background:var(--border-subtle); flex-shrink:0; }
    .pfm-fields { display:flex; flex-direction:column; gap:12px; }
    .pfm-label { font-size:.8rem; font-weight:600; color:var(--text-secondary); margin-bottom:4px; display:block; }
    .pfm-req { color:var(--color-danger,#EF4444); }
    .pfm-hint { color:var(--text-tertiary); font-weight:400; }
    .pfm-input { font-size:.875rem !important; border-radius:10px !important; }
    .pfm-input:focus { border-color:var(--color-primary) !important; box-shadow:0 0 0 3px var(--color-primary-bg) !important; outline:none !important; }
    .pfm-input-wrap { position:relative; display:flex; align-items:center; }
    .pfm-input-prefix { position:absolute; left:11px; color:var(--text-tertiary); display:flex; pointer-events:none; }
    .pfm-input--prefixed { padding-left:34px !important; }
    .pfm-footer { position:sticky; bottom:0; background:var(--surface-card); border-top:1px solid var(--border-subtle); padding:14px 22px; display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:auto; flex-shrink:0; }
    .pfm-error { color:var(--color-danger,#EF4444); font-size:.8rem; flex:1; margin:0; min-height:1em; }
    .pfm-footer-actions { display:flex; gap:10px; flex-shrink:0; }
    .pfm-save-btn { display:flex; align-items:center; gap:7px; }
    .pfm-type-grid { display:flex; flex-wrap:wrap; gap:6px; }
    .pfm-type-pill { padding:5px 14px; border-radius:999px; font-size:.8rem; font-weight:600; border:1.5px solid var(--border-default); background:var(--surface-card); color:var(--text-secondary); cursor:pointer; transition:all .15s; white-space:nowrap; }
    .pfm-type-pill:hover { border-color:var(--color-primary); color:var(--color-primary); }
    .pfm-type-pill--active { background:linear-gradient(135deg,#4A6CF7,#6D8DFF); color:#fff; border-color:transparent; box-shadow:0 2px 8px rgba(74,108,247,.3); }
    .pfm-dropzone { border:2px dashed var(--border-default); border-radius:12px; padding:20px 16px; text-align:center; cursor:pointer; transition:all .2s ease; background:var(--bg-secondary); }
    .pfm-dropzone:hover { border-color:var(--color-primary); background:rgba(0,89,48,0.04); }
    .pfm-dropzone--has-file { border-style:solid; border-color:var(--color-primary); background:var(--surface-card); }
    .pfm-preview-box { position:relative; width:100%; max-height:180px; overflow:hidden; border-radius:8px; border:1px solid var(--border-default); }
    .pfm-preview-img { width:100%; height:180px; object-fit:cover; display:block; }
    .pfm-preview-remove { position:absolute; top:8px; right:8px; width:28px; height:28px; border-radius:6px; background:rgba(0,0,0,0.65); color:#fff; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:background .15s; }
    .pfm-preview-remove:hover { background:#EF4444; }
    .pfm-tag-chips { display:flex; flex-wrap:wrap; gap:5px; margin-top:6px; }
    .pfm-tag-pill { background:var(--surface-card); border:1px solid var(--border-default); color:var(--text-secondary); font-size:0.72rem; font-weight:600; padding:2px 8px; border-radius:99px; cursor:pointer; transition:all .15s; }
    .pfm-tag-pill:hover { border-color:var(--color-primary); color:var(--color-primary); background:var(--color-primary-bg); }
    .pfm-box--wide { max-width: 580px; }
    .pfm-chips-group { display: flex; flex-direction: column; gap: 5px; margin-top: 4px; }
    .pfm-chips-label { font-size: .69rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-tertiary); display: flex; align-items: center; gap: 4px; }
    .pfm-pills-row { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .pfm-chip-btn { padding: 3px 10px; border-radius: 99px; font-size: .74rem; font-weight: 600; border: 1px solid var(--border-default); background: var(--surface-card); color: var(--text-secondary); cursor: pointer; transition: all .15s; display: inline-flex; align-items: center; gap: 4px; user-select: none; }
    .pfm-chip-btn:hover { border-color: var(--color-primary); color: var(--color-primary); background: var(--surface-hover); }
    .pfm-chip-btn--active { background: var(--color-primary, #005930) !important; color: #fff !important; border-color: transparent !important; box-shadow: 0 1px 4px rgba(0,0,0,0.15); }
    .pfm-chip-btn--accent { background: rgba(74,108,247,0.08); border-color: rgba(74,108,247,0.3); color: #4A6CF7; }
    .pfm-chip-btn--accent:hover { background: rgba(74,108,247,0.16); border-color: #4A6CF7; color: #3B5DE7; }
    .pfm-chip-btn--success { background: rgba(16,185,129,0.08); border-color: rgba(16,185,129,0.3); color: #10B981; }
    .pfm-chip-btn--success:hover { background: rgba(16,185,129,0.16); border-color: #10B981; color: #059669; }
    
    /* Toggle Switch */
    .pfm-toggle-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; background: var(--bg-secondary); border-radius: 10px; border: 1px solid var(--border-subtle); margin-bottom: 6px; cursor: pointer; user-select: none; }
    .pfm-toggle-label { font-size: .8rem; font-weight: 600; color: var(--text-primary); display: flex; align-items: center; gap: 8px; }
    .pfm-switch { position: relative; width: 36px; height: 20px; flex-shrink: 0; }
    .pfm-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
    .pfm-switch-slider { position: absolute; inset: 0; background: var(--border-default); border-radius: 99px; transition: .2s; cursor: pointer; }
    .pfm-switch-slider:before { content: ''; position: absolute; height: 14px; width: 14px; left: 3px; bottom: 3px; background: #fff; border-radius: 50%; transition: .2s; box-shadow: 0 1px 3px rgba(0,0,0,0.25); }
    .pfm-switch input:checked + .pfm-switch-slider { background: var(--color-primary, #005930); }
    .pfm-switch input:checked + .pfm-switch-slider:before { transform: translateX(16px); }

    /* Duration & Badges */
    .pfm-duration-badge { font-size: .72rem; font-weight: 700; color: var(--color-primary); background: rgba(0,89,48,0.08); padding: 2px 8px; border-radius: 6px; margin-left: auto; }

    /* Student Active OJT Import Banner */
    .pfm-ojt-banner { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; background: linear-gradient(135deg, rgba(74,108,247,0.09), rgba(16,185,129,0.09)); border: 1px solid rgba(74,108,247,0.28); border-radius: 12px; margin-bottom: 8px; }
    .pfm-ojt-banner-left { display: flex; align-items: center; gap: 10px; }
    .pfm-ojt-banner-icon { width: 34px; height: 34px; border-radius: 9px; background: linear-gradient(135deg,#4A6CF7,#6D8DFF); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .pfm-ojt-banner-title { font-size: .82rem; font-weight: 700; color: var(--text-primary); }
    .pfm-ojt-banner-sub { font-size: .73rem; color: var(--text-secondary); }
    .pfm-ojt-banner-btn { padding: 5px 12px; font-size: .75rem; font-weight: 700; border-radius: 8px; background: linear-gradient(135deg,#4A6CF7,#6D8DFF); color: #fff; border: none; cursor: pointer; flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px; transition: transform .15s, box-shadow .15s; }
    .pfm-ojt-banner-btn:hover { transform: translateY(-1px); box-shadow: 0 3px 8px rgba(74,108,247,0.3); }

    /* Interactive Skill Tags */
    .pfm-skill-tags-box { border: 1px solid var(--border-default); border-radius: 10px; background: var(--surface-card); padding: 6px 8px; display: flex; flex-wrap: wrap; gap: 5px; align-items: center; min-height: 40px; }
    .pfm-skill-tag { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; font-size: .74rem; font-weight: 600; border-radius: 99px; background: rgba(0,89,48,0.1); color: var(--color-primary, #005930); border: 1px solid rgba(0,89,48,0.2); user-select: none; }
    .pfm-skill-tag-del { border: none; background: transparent; cursor: pointer; padding: 0; display: flex; color: inherit; opacity: .6; transition: opacity .15s; }
    .pfm-skill-tag-del:hover { opacity: 1; }
    .pfm-skill-input { border: none !important; outline: none !important; font-size: .8rem !important; flex: 1; min-width: 130px; background: transparent !important; color: var(--text-primary); padding: 3px 4px; box-shadow: none !important; }

    /* Live Preview Card */
    .pfm-preview-card { border-radius: 12px; padding: 12px 14px; background: var(--bg-secondary); border: 1px dashed var(--border-default); display: flex; flex-direction: column; gap: 6px; }
    .pfm-preview-card-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .pfm-preview-card-title { font-size: .88rem; font-weight: 700; color: var(--text-primary); }
    .pfm-preview-card-sub { font-size: .78rem; color: var(--text-secondary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .pfm-preview-card-date { font-size: .72rem; color: var(--text-tertiary); font-weight: 600; white-space: nowrap; }
    .pfm-preview-card-desc { font-size: .77rem; color: var(--text-secondary); line-height: 1.4; white-space: pre-line; }
    .pfm-preview-card-skills { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
    .pfm-preview-card-skill { font-size: .67rem; padding: 1px 7px; border-radius: 99px; background: var(--surface-card); color: var(--text-secondary); border: 1px solid var(--border-default); font-weight: 600; }
    .pfm-it-badge { display: inline-flex; align-items: center; gap: 4px; font-size: .67rem; font-weight: 700; padding: 1px 6px; border-radius: 99px; background: rgba(16,185,129,0.12); color: #10B981; border: 1px solid rgba(16,185,129,0.25); }

    .pfm-grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .pfm-grid-3 { display:grid; grid-template-columns:1fr 1fr 100px; gap:10px; }
    @media (max-width: 576px) {
      .pfm-header { padding:14px 16px; }
      .pfm-section { padding:14px 16px; }
      .pfm-footer { padding:12px 16px; flex-wrap:wrap; }
      .pfm-footer-actions { width:100%; justify-content:flex-end; flex-wrap:wrap; }
      .pfm-grid-2 { grid-template-columns:1fr; }
      .pfm-grid-3 { grid-template-columns:1fr 1fr; }
      .pfm-grid-3 > :last-child { grid-column:span 2; }
    }
    ${extra}`;
}

/* ── Save button icon helper ── */
const SAVE_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`;
const SPIN_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:spin .7s linear infinite"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;

/* ── Edit About Modal ── */
function openEditAboutModal() {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box pfm-box" role="dialog" aria-modal="true">
      <div class="pfm-header">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#10B981,#34D399);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          </div>
          <div>
            <h3 class="pfm-title">Edit About Me</h3>
            <p class="pfm-subtitle">Update your public profile information</p>
          </div>
        </div>
        <button type="button" class="pfm-close-btn" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <form id="pfm-form" class="pfm-form-body" novalidate>

        <!-- Profile -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg>
            Profile
          </div>
          <div class="pfm-fields">
            <div class="form-group">
              <label class="pfm-label">Headline</label>
              <input class="form-input pfm-input" name="headline" placeholder="e.g. BSIT Student · Frontend Developer" value="${P.headline || ''}">
            </div>
            <div class="form-group">
              <label class="pfm-label">Bio</label>
              <textarea class="form-input form-textarea pfm-input" name="bio" rows="4" placeholder="Tell us about yourself…">${P.bio || ''}</textarea>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Contact -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13.6 19.79 19.79 0 0 1 1.61 5.1 2 2 0 0 1 3.58 3h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L7.91 10.6A16 16 0 0 0 13.4 16.09l1.96-1.96a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            Contact
          </div>
          <div class="pfm-fields" style="flex-direction:row;gap:10px;">
            <div class="form-group" style="flex:1;">
              <label class="pfm-label">Phone</label>
              <input class="form-input pfm-input" name="phone" type="tel" placeholder="+63 912 345 6789" value="${P.phone || ''}">
            </div>
            <div class="form-group" style="flex:1;">
              <label class="pfm-label">City / Location</label>
              <input class="form-input pfm-input" name="location" placeholder="Bacolod City, Philippines" value="${P.location || ''}">
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Links -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
            Links
          </div>
          <div class="pfm-fields">
            <div class="form-group">
              <label class="pfm-label">GitHub</label>
              <div class="pfm-input-wrap">
                <span class="pfm-input-prefix"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg></span>
                <input class="form-input pfm-input pfm-input--prefixed" name="github_url" placeholder="github.com/username" value="${P.github_url || ''}">
              </div>
            </div>
            <div class="form-group">
              <label class="pfm-label">LinkedIn</label>
              <div class="pfm-input-wrap">
                <span class="pfm-input-prefix"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg></span>
                <input class="form-input pfm-input pfm-input--prefixed" name="linkedin_url" placeholder="linkedin.com/in/username" value="${P.linkedin_url || ''}">
              </div>
            </div>
            <div class="form-group">
              <label class="pfm-label">Portfolio Website</label>
              <div class="pfm-input-wrap">
                <span class="pfm-input-prefix"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></span>
                <input class="form-input pfm-input pfm-input--prefixed" name="portfolio_url" placeholder="yoursite.dev" value="${P.portfolio_url || ''}">
              </div>
            </div>
            <div class="form-group">
              <label class="pfm-label">OJT Requirements Drive Link (e.g. Google Drive)</label>
              <div class="pfm-input-wrap">
                <span class="pfm-input-prefix">${icon('folder', 14)}</span>
                <input class="form-input pfm-input pfm-input--prefixed" name="requirements_drive_url" type="url" placeholder="https://drive.google.com/drive/folders/..." value="${P.requirements_drive_url || ''}">
              </div>
              <span style="font-size:0.73rem;color:var(--text-tertiary);margin-top:3px;display:block;">Upload your required OJT documents into a cloud drive and share the link here.</span>
            </div>
          </div>
        </div>

        <!-- Footer (sticky) -->
        <div class="pfm-footer">
          <p class="pfm-error" id="pfm-error"></p>
          <div class="pfm-footer-actions">
            <button type="button" class="btn btn--ghost pfm-cancel">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn">${SAVE_ICON} Save Changes</button>
          </div>
        </div>
      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.pfm-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('.pfm-close-btn').onclick = close;
  overlay.querySelector('.pfm-cancel').onclick     = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  overlay.querySelector('#pfm-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl   = overlay.querySelector('#pfm-error');
    const saveBtn = overlay.querySelector('.pfm-save-btn');
    saveBtn.disabled = true;
    saveBtn.innerHTML = `${SPIN_ICON} Saving…`;
    const form = new FormData(e.target);
    const data = {
      headline: formVal(form, 'headline'), bio: formVal(form, 'bio'),
      phone: formVal(form, 'phone'), location: formVal(form, 'location'),
      github_url: formVal(form, 'github_url'), linkedin_url: formVal(form, 'linkedin_url'),
      portfolio_url: formVal(form, 'portfolio_url'),
      requirements_drive_url: formVal(form, 'requirements_drive_url'),
    };
    try {
      const res = await apiPut('/student/about', data);
      Object.assign(P, data);
      if (res?.data?.requirements_drive_url !== undefined) {
        P.requirements_drive_url = res.data.requirements_drive_url;
      }
      const headerHeadline = document.getElementById('profile-headline');
      if (headerHeadline) headerHeadline.textContent = P.headline || '';
      const metaLocation = document.getElementById('profile-location');
      if (metaLocation) metaLocation.textContent = P.location || '—';
      renderProfileLinks();
      close();
      renderAbout();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} Save Changes`;
      errEl.textContent = err.message || 'Save failed. Try again.';
    }
  });
}

/* ── Requirements Drive Modal (Unified Master Drive + Trainee Subfolder Submission) ── */
function openRequirementsDriveModal() {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();
  const activeReq = Array.isArray(REQS) && REQS.length ? REQS[0] : null;

  const reqStatus = activeReq?.status || 'pending';
  const statusLabels = {
    verified:       { label: 'Verified & Approved', bg: 'rgba(16,185,129,0.12)', color: '#059669', border: 'rgba(16,185,129,0.3)', icon: 'checkCircle' },
    needs_revision: { label: 'Revision Needed',      bg: 'rgba(239,68,68,0.12)',  color: '#DC2626', border: 'rgba(239,68,68,0.3)',  icon: 'alertTriangle' },
    submitted:      { label: 'Under Review',         bg: 'rgba(2,132,199,0.12)',  color: '#0284c7', border: 'rgba(2,132,199,0.3)',  icon: 'clock' },
    pending:        { label: 'Action Required',      bg: 'rgba(0,89,48,0.10)',    color: '#005930', border: 'rgba(0,89,48,0.25)',   icon: 'folder' },
  };
  const currentStMeta = statusLabels[reqStatus] || statusLabels.pending;
  const items = (activeReq && Array.isArray(activeReq.items)) ? activeReq.items : [];
  const itemsCount = items.length;
  const approvedCount = items.filter(it => (typeof it === 'object' && it?.status === 'approved')).length;
  const revisionCount = items.filter(it => (typeof it === 'object' && it?.status === 'needs_revision')).length;

  const user = getState('user') || storeUser || {};
  const studentFolderExample = `${user.student_id ? user.student_id : '202X-XXXX'} - ${user.last_name && user.first_name ? `${user.last_name}, ${user.first_name}` : (user.name || 'Your Name')}`;

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box pfm-box req-modal-box" role="dialog" aria-modal="true" style="max-width:620px;border-radius:18px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.24);">
      
      <!-- Top Brand Color Accent Bar -->
      <div style="height:4px;background:linear-gradient(90deg, #005930 0%, #10B981 50%, #34D399 100%);width:100%;"></div>

      <!-- Header -->
      <div class="pfm-header" style="padding:18px 24px;border-bottom:1px solid var(--border-subtle);background:var(--bg-elevated, #ffffff);">
        <div class="pfm-header-left" style="display:flex;align-items:center;gap:14px;">
          <div class="pfm-icon-box" style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg, #005930 0%, #1A7A4A 100%);color:#ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,89,48,0.22);flex-shrink:0;">
            ${icon('folderOpen', 22)}
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px;">
              <h3 class="pfm-title" style="font-size:1.1rem;font-weight:700;color:var(--text-primary);margin:0;">
                ${escapeHtml(activeReq ? activeReq.title : 'Pre-Deployment OJT Document Packet')}
              </h3>
              <span style="font-size:0.68rem;font-weight:700;padding:2px 8px;border-radius:99px;background:${currentStMeta.bg};color:${currentStMeta.color};border:1px solid ${currentStMeta.border};display:inline-flex;align-items:center;gap:4px;">
                ${icon(currentStMeta.icon, 10)} ${currentStMeta.label}
              </span>
            </div>
            <p class="pfm-subtitle" style="font-size:0.78rem;color:var(--text-tertiary);margin:0;display:flex;align-items:center;gap:5px;">
              ${activeReq?.supervisor?.name ? `${icon('shield', 12)} Assigned by <strong style="color:var(--text-secondary);">${escapeHtml(activeReq.supervisor.name)}</strong> (OJT Coordinator)` : 'OJT Document Submission Packet'}
            </p>
          </div>
        </div>
        <button type="button" class="pfm-close-btn" aria-label="Close" style="width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:none;background:var(--bg-secondary);color:var(--text-secondary);cursor:pointer;transition:all .18s ease;">${icon('x', 18)}</button>
      </div>

      <form id="pfm-drive-form" class="pfm-form-body" novalidate style="background:var(--bg-primary, #F8FAFC);padding:0;max-height:calc(85vh - 120px);overflow-y:auto;">
        
        <!-- Coordinator Overall Feedback Alert (if needs revision) -->
        ${(reqStatus === 'needs_revision' && activeReq?.supervisor_remarks) ? `
          <div style="margin:16px 22px 0;padding:12px 14px;background:#FEF2F2;border:1px solid #FECACA;border-left:4px solid #EF4444;border-radius:10px;display:flex;align-items:flex-start;gap:10px;font-size:0.82rem;color:#991B1B;line-height:1.5;">
            <span style="color:#DC2626;flex-shrink:0;margin-top:1px;">${icon('alertTriangle', 16)}</span>
            <div>
              <strong style="color:#7F1D1D;display:block;margin-bottom:2px;">Coordinator Overall Revision Notes:</strong>
              ${escapeHtml(activeReq.supervisor_remarks)}
            </div>
          </div>
        ` : ''}

        <!-- 3-Step Workflow Guidance -->
        <div style="margin:16px 22px 10px;background:var(--bg-elevated, #ffffff);border:1px solid var(--border-default);border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,0.03);">
          <div style="font-size:0.75rem;font-weight:700;color:#005930;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;">
            <span style="display:inline-flex;align-items:center;gap:6px;">${icon('folderOpen', 14)} Submission Instructions</span>
            <span style="font-size:0.72rem;font-weight:600;color:var(--text-tertiary);text-transform:none;">3 Easy Steps</span>
          </div>

          <!-- Step 1 Card: Unified Master Drive Link -->
          <div style="background:rgba(0,89,48,0.04);border:1.5px solid rgba(0,89,48,0.18);border-radius:10px;padding:12px 14px;margin-bottom:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:7px;">
                <span style="width:22px;height:22px;border-radius:50%;background:#005930;color:#ffffff;font-size:0.75rem;font-weight:700;display:inline-flex;align-items:center;justify-content:center;">1</span>
                <strong style="font-size:0.82rem;color:#005930;">Open Class Master Drive</strong>
              </div>
              ${activeReq?.master_drive_url ? `
                <a href="${activeReq.master_drive_url}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;background:#005930;color:#ffffff;border-radius:8px;font-size:0.78rem;font-weight:700;text-decoration:none;box-shadow:0 2px 6px rgba(0,89,48,0.25);transition:all .15s ease;">
                  ${icon('externalLink', 12)} Open Section Drive
                </a>
              ` : `
                <span style="font-size:0.72rem;color:var(--text-tertiary);font-style:italic;">Drive link pending coordinator setup</span>
              `}
            </div>
            <p style="font-size:0.75rem;color:var(--text-secondary);margin:0;line-height:1.45;">
              Create your trainee subfolder inside the Master Drive named:<br/>
              <code style="display:inline-block;margin-top:4px;padding:3px 8px;background:#ffffff;border:1px solid rgba(0,89,48,0.22);border-radius:6px;color:#005930;font-weight:700;font-size:0.77rem;">
                ${escapeHtml(studentFolderExample)}
              </code>
            </p>
          </div>

          <!-- Step 2: Upload Files -->
          <div style="background:var(--bg-secondary);border:1px solid var(--border-subtle);border-radius:10px;padding:10px 14px;margin-bottom:10px;display:flex;align-items:center;gap:10px;">
            <span style="width:22px;height:22px;border-radius:50%;background:rgba(0,89,48,0.12);color:#005930;font-size:0.75rem;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">2</span>
            <div style="font-size:0.76rem;color:var(--text-secondary);line-height:1.4;">
              <strong style="color:var(--text-primary);display:block;">Upload Required Documents</strong>
              Upload completed, signed, and stamped PDFs into your trainee subfolder.
            </div>
          </div>

          <!-- Step 3: Paste & Submit -->
          <div style="background:var(--bg-secondary);border:1px solid var(--border-subtle);border-radius:10px;padding:10px 14px;display:flex;align-items:center;gap:10px;">
            <span style="width:22px;height:22px;border-radius:50%;background:rgba(0,89,48,0.12);color:#005930;font-size:0.75rem;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">3</span>
            <div style="font-size:0.76rem;color:var(--text-secondary);line-height:1.4;">
              <strong style="color:var(--text-primary);display:block;">Paste Subfolder Link Below & Submit</strong>
              Set subfolder link sharing to <em>"Anyone with link can view"</em> and submit.
            </div>
          </div>
        </div>

        <!-- Required Documents Checklist & Review Status -->
        ${itemsCount > 0 ? `
          <div class="pfm-section" style="padding:10px 22px 10px;">
            <div class="pfm-section-label" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <span style="display:inline-flex;align-items:center;gap:6px;font-size:0.74rem;font-weight:700;color:var(--text-tertiary);text-transform:uppercase;letter-spacing:0.06em;">
                ${icon('clipboardCheck', 14)} Document Checklist & Review Status
              </span>
              <span style="font-size:0.72rem;font-weight:700;background:${approvedCount === itemsCount ? 'rgba(16,185,129,0.1)' : 'rgba(0,89,48,0.08)'};color:${approvedCount === itemsCount ? '#059669' : '#005930'};padding:2px 10px;border-radius:99px;border:1px solid ${approvedCount === itemsCount ? 'rgba(16,185,129,0.25)' : 'rgba(0,89,48,0.18)'};">
                ${approvedCount} of ${itemsCount} Approved
              </span>
            </div>

            <div style="background:var(--bg-elevated, #ffffff);border:1px solid var(--border-default);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;box-shadow:inset 0 1px 2px rgba(0,0,0,0.02);">
              ${items.map((it, idx) => {
                const itName = getReqItemName(it);
                const st = (typeof it === 'object' && it?.status) ? it.status : 'pending';
                const remarks = (typeof it === 'object' && it?.remarks) ? it.remarks : null;
                const isApproved = st === 'approved';
                const isRevision = st === 'needs_revision';
                return `
                  <div style="display:flex;flex-direction:column;gap:4px;padding:8px 10px;border-radius:8px;background:${isRevision ? '#FEF2F2' : (isApproved ? 'rgba(16,185,129,0.04)' : 'var(--bg-secondary)')};border:1px solid ${isRevision ? '#FECACA' : (isApproved ? 'rgba(16,185,129,0.2)' : 'transparent')};transition:all .15s ease;">
                    <div style="display:flex;align-items:center;gap:10px;">
                      <span style="width:22px;height:22px;border-radius:6px;background:${isApproved ? 'rgba(16,185,129,0.15)' : (isRevision ? '#FEE2E2' : 'rgba(0,89,48,0.1)')};color:${isApproved ? '#059669' : (isRevision ? '#DC2626' : '#005930')};display:inline-flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;flex-shrink:0;">
                        ${isApproved ? icon('check', 12) : (isRevision ? icon('alertTriangle', 12) : (idx + 1))}
                      </span>
                      <span style="font-size:0.81rem;font-weight:600;color:var(--text-primary);flex:1;line-height:1.35;">
                        ${escapeHtml(itName)}
                      </span>
                      ${isApproved ? `
                        <span style="font-size:0.67rem;padding:2px 8px;border-radius:6px;background:rgba(16,185,129,0.12);color:#059669;font-weight:700;flex-shrink:0;border:1px solid rgba(16,185,129,0.25);display:inline-flex;align-items:center;gap:3px;">
                          ${icon('checkCircle', 10)} Approved
                        </span>
                      ` : (isRevision ? `
                        <span style="font-size:0.67rem;padding:2px 8px;border-radius:6px;background:#FEE2E2;color:#DC2626;font-weight:700;flex-shrink:0;border:1px solid #FECACA;display:inline-flex;align-items:center;gap:3px;">
                          ${icon('alertTriangle', 10)} Needs Revision
                        </span>
                      ` : `
                        <span style="font-size:0.67rem;padding:2px 8px;border-radius:6px;background:var(--bg-elevated);color:var(--text-tertiary);font-weight:600;flex-shrink:0;border:1px solid var(--border-subtle);display:inline-flex;align-items:center;gap:3px;">
                          ${icon('clock', 10)} Pending
                        </span>
                      `)}
                    </div>
                    ${remarks ? `
                      <div style="margin-left:32px;font-size:0.74rem;color:#991B1B;background:rgba(239,68,68,0.06);border-left:3px solid #EF4444;padding:4px 8px;border-radius:4px;line-height:1.4;">
                        <strong>Coordinator Note:</strong> ${escapeHtml(remarks)}
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : `
          <div class="pfm-section" style="padding:10px 22px 10px;">
            <div style="background:var(--bg-elevated, #ffffff);border:1.5px dashed var(--border-default);border-radius:12px;padding:12px 14px;font-size:0.8rem;color:var(--text-secondary);line-height:1.5;display:flex;align-items:center;gap:10px;">
              <span style="color:#005930;flex-shrink:0;">${icon('info', 18)}</span>
              <span>No requirement packet has been assigned yet by your coordinator. You can still save your Google Drive folder link below in advance.</span>
            </div>
          </div>
        `}

        <!-- Coordinator Instructions Card (if any) -->
        ${activeReq?.instructions ? `
          <div style="margin:0 22px 12px;padding:10px 14px;background:rgba(0,89,48,0.05);border-left:3.5px solid #005930;border-radius:8px;font-size:0.78rem;color:var(--text-secondary);line-height:1.5;">
            <div style="font-weight:700;color:#005930;margin-bottom:3px;display:flex;align-items:center;gap:6px;">
              ${icon('info', 13)} Coordinator Instructions
            </div>
            <div>${escapeHtml(activeReq.instructions)}</div>
          </div>
        ` : ''}

        <!-- Student Subfolder Drive Link Input Section -->
        <div class="pfm-section" style="padding:4px 22px 18px;">
          <div class="pfm-fields">
            <div class="form-group" style="margin-bottom:0;">
              <label class="pfm-label" style="font-size:0.83rem;font-weight:700;color:var(--text-primary);margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
                <span>Your Trainee Subfolder URL</span>
                <span id="link-valid-tag" style="font-size:0.72rem;font-weight:600;display:none;"></span>
              </label>

              <div class="pfm-input-wrap" style="position:relative;">
                <span class="pfm-input-prefix" style="left:12px;color:#005930;">${icon('folderOpen', 16)}</span>
                <input 
                  class="form-input pfm-input pfm-input--prefixed" 
                  id="req-drive-input"
                  name="requirements_drive_url" 
                  type="url" 
                  placeholder="https://drive.google.com/drive/folders/..." 
                  value="${P.requirements_drive_url || activeReq?.drive_url || ''}"
                  style="padding-left:38px;padding-right:14px;height:44px;font-size:0.88rem;border:1.5px solid var(--border-default);border-radius:10px;background:var(--bg-elevated,#ffffff);transition:all .2s ease;"
                  required
                />
              </div>

              <!-- Currently Submitted Link Preview -->
              ${(P.requirements_drive_url || activeReq?.drive_url) ? `
                <div style="margin-top:10px;padding:10px 14px;background:rgba(0,89,48,0.06);border:1px solid rgba(0,89,48,0.22);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                    <span style="color:#005930;flex-shrink:0;">${icon('checkCircle', 15)}</span>
                    <span style="font-size:0.78rem;font-weight:600;color:#005930;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${P.requirements_drive_url || activeReq?.drive_url}">
                      ${P.requirements_drive_url || activeReq?.drive_url}
                    </span>
                  </div>
                  <a href="${P.requirements_drive_url || activeReq?.drive_url}" target="_blank" rel="noopener" style="font-size:0.75rem;font-weight:700;color:#005930;text-decoration:none;display:inline-flex;align-items:center;gap:4px;padding:4px 10px;background:#ffffff;border:1px solid rgba(0,89,48,0.25);border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.04);transition:all .15s ease;">
                    Open Subfolder ${icon('externalLink', 12)}
                  </a>
                </div>
              ` : ''}

            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="pfm-footer" style="padding:14px 24px;border-top:1px solid var(--border-subtle);background:var(--bg-elevated, #ffffff);display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <p class="pfm-error" id="pfm-drive-error" style="font-size:0.8rem;color:#DC2626;margin:0;"></p>
          <div class="pfm-footer-actions" style="display:flex;align-items:center;gap:10px;">
            <button type="button" class="btn btn--ghost pfm-cancel" style="padding:10px 18px;border-radius:10px;font-size:0.88rem;font-weight:600;border:1.5px solid var(--border-default);background:var(--bg-secondary);color:var(--text-secondary);cursor:pointer;transition:all .18s ease;">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn" style="padding:10px 22px;border-radius:10px;font-size:0.88rem;font-weight:700;background:linear-gradient(135deg, #005930 0%, #1A7A4A 100%);color:#ffffff;border:none;box-shadow:0 4px 14px rgba(0,89,48,0.3);cursor:pointer;display:inline-flex;align-items:center;gap:8px;transition:all .2s ease;">
              ${SAVE_ICON} <span>${reqStatus === 'needs_revision' ? 'Resubmit for Review' : (reqStatus === 'verified' ? 'Update Subfolder Link' : (activeReq ? 'Submit for Review' : 'Save Drive Link'))}</span>
            </button>
          </div>
        </div>

      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.pfm-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('.pfm-close-btn').onclick = close;
  overlay.querySelector('.pfm-cancel').onclick     = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  // Live URL validation feedback
  const driveInput = overlay.querySelector('#req-drive-input');
  const validTag   = overlay.querySelector('#link-valid-tag');

  function validateUrl() {
    const val = (driveInput?.value || '').trim();
    if (!val) {
      if (validTag) validTag.style.display = 'none';
      return;
    }
    const isDrive = /drive\.google\.com|onedrive|1drv\.ms|dropbox\.com/i.test(val);
    const isValidHttp = /^https?:\/\//i.test(val);

    if (validTag) {
      validTag.style.display = 'inline-flex';
      if (isDrive) {
        validTag.innerHTML = `<span style="color:#059669;display:inline-flex;align-items:center;gap:3px;">${icon('checkCircle', 12)} Trainee Drive Link</span>`;
      } else if (isValidHttp) {
        validTag.innerHTML = `<span style="color:#0284c7;display:inline-flex;align-items:center;gap:3px;">${icon('check', 12)} Valid Link Format</span>`;
      } else {
        validTag.innerHTML = `<span style="color:#DC2626;display:inline-flex;align-items:center;gap:3px;">${icon('alertTriangle', 12)} Include https://</span>`;
      }
    }
  }

  driveInput?.addEventListener('input', validateUrl);
  validateUrl();

  overlay.querySelector('#pfm-drive-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl   = overlay.querySelector('#pfm-drive-error');
    const saveBtn = overlay.querySelector('.pfm-save-btn');
    const form    = new FormData(e.target);
    const driveUrl = formVal(form, 'requirements_drive_url');

    if (!driveUrl || !driveUrl.trim()) {
      if (errEl) errEl.textContent = 'Please enter a valid Google Drive or OneDrive folder link.';
      driveInput?.focus();
      return;
    }

    saveBtn.disabled = true;
    saveBtn.innerHTML = `${SPIN_ICON} <span>Submitting…</span>`;

    try {
      const res = await apiPut('/student/requirements/submit', {
        requirements_drive_url: driveUrl,
        requirement_id: activeReq?.id || null,
      });
      const resolvedUrl = res.requirements_drive_url ?? (driveUrl ? (driveUrl.startsWith('http') ? driveUrl : `https://${driveUrl}`) : null);
      P.requirements_drive_url = resolvedUrl;
      if (activeReq) {
        if (res.requirement) {
          Object.assign(activeReq, res.requirement);
        } else if (resolvedUrl) {
          activeReq.status = 'submitted';
          activeReq.drive_url = resolvedUrl;
        }
      }
      renderProfileLinks();
      close();
      renderAbout();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} <span>${reqStatus === 'needs_revision' ? 'Resubmit for Review' : (reqStatus === 'verified' ? 'Update Subfolder Link' : (activeReq ? 'Submit for Review' : 'Save Drive Link'))}</span>`;
      if (errEl) errEl.textContent = err.message || 'Save failed. Please check your network and try again.';
    }
  });
}

/* ── Experience Modal (Dynamic & Low-Typing) ── */
function openExpModal(exp) {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  const EXP_TYPES = ['OJT', 'Freelance', 'Volunteer', 'Full-time', 'Part-time'];
  let selectedType = exp?.type || 'OJT';

  // Parse existing or default dates
  const startParsed = parseMonthYear(exp?.period_start);
  const endParsed   = parseMonthYear(exp?.period_end);
  const currentYear = new Date().getFullYear();

  let startMonth = startParsed.month || 'Jan';
  let startYear  = startParsed.year  || String(currentYear);
  let endMonth   = endParsed.month   || '';
  let endYear    = endParsed.year    || '';
  let isCurrent  = exp ? (exp.is_current || !exp.period_end || exp.period_end.toLowerCase() === 'present') : true;

  // Skills array state
  let selectedSkills = safeArray(exp?.skills);

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';

  // Build year options
  const yearOptions = [];
  for (let y = currentYear + 1; y >= currentYear - 15; y--) {
    yearOptions.push(y);
  }

  // Active OJT detection for 1-click import
  const hasActiveOjt = !exp && activeOjt && activeOjt.company;

  // User's own portfolio skills (for quick add)
  const profileSkillNames = (SKL || []).map(s => s.name).filter(Boolean);

  overlay.innerHTML = `
    <div class="modal-box pfm-box pfm-box--wide" role="dialog" aria-modal="true">
      <div class="pfm-header">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#4A6CF7,#6D8DFF);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>
          </div>
          <div>
            <h3 class="pfm-title">${exp ? 'Edit Experience' : 'Add Experience'}</h3>
            <p class="pfm-subtitle">${exp ? 'Update your role & key responsibilities' : 'Fast add with smart suggestions & 1-click presets'}</p>
          </div>
        </div>
        <button type="button" class="pfm-close-btn" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <form id="pfm-form" class="pfm-form-body" novalidate>

        ${hasActiveOjt ? `
        <!-- 1-Click Import Active OJT Placement Banner -->
        <div style="padding:14px 22px 0;">
          <div class="pfm-ojt-banner">
            <div class="pfm-ojt-banner-left">
              <div class="pfm-ojt-banner-icon">${icon('zap', 18)}</div>
              <div>
                <div class="pfm-ojt-banner-title">Active OJT Placement Detected</div>
                <div class="pfm-ojt-banner-sub">${activeOjt.company} &middot; ${activeOjt.position || 'OJT Trainee'}</div>
              </div>
            </div>
            <button type="button" class="pfm-ojt-banner-btn" id="pfm-import-ojt-btn">
              ${icon('download', 13)} Import Details
            </button>
          </div>
        </div>` : ''}

        <!-- Type & Role -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            Experience Type & Role
          </div>
          <div class="pfm-fields">
            <div class="form-group">
              <label class="pfm-label">Experience Type</label>
              <input type="hidden" name="type" id="pfm-type-val" value="${selectedType}">
              <div class="pfm-type-grid" id="pfm-type-grid">
                ${EXP_TYPES.map(t => `<button type="button" class="pfm-type-pill${t === selectedType ? ' pfm-type-pill--active' : ''}" data-type="${t}">${t}</button>`).join('')}
              </div>
            </div>

            <!-- Dynamic Role Suggestions -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('sparkles', 12)} Quick Job Title Presets</span>
              <div class="pfm-pills-row" id="pfm-role-suggestions">
                <!-- populated by renderRoleSuggestions() -->
              </div>
            </div>

            <div class="pfm-grid-2">
              <div class="form-group">
                <label class="pfm-label">Job Title <span class="pfm-req">*</span></label>
                <input class="form-input pfm-input" name="role" id="pfm-role-input" required placeholder="e.g. Frontend Developer Intern" value="${exp?.role || ''}" list="pfm-roles-dl" autocomplete="off">
                <datalist id="pfm-roles-dl">
                  ${(ROLE_SUGGESTIONS_BY_TYPE[selectedType] || []).map(r => `<option value="${r}">`).join('')}
                </datalist>
              </div>
              <div class="form-group">
                <label class="pfm-label">Company / Organization <span class="pfm-req">*</span></label>
                <input class="form-input pfm-input" name="company" id="pfm-company-input" required placeholder="e.g. TechCorp Solutions" value="${exp?.company || ''}" list="pfm-companies-dl" autocomplete="off">
                <datalist id="pfm-companies-dl">
                  ${PARTNER_COMPANIES_FALLBACK.map(c => `<option value="${c.name}">`).join('')}
                </datalist>
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Timeline & Duration -->
        <div class="pfm-section">
          <div class="pfm-section-label" style="justify-content:space-between;">
            <span style="display:flex;align-items:center;gap:6px;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              Period & Timeline
            </span>
            <span class="pfm-duration-badge" id="pfm-duration-badge"></span>
          </div>

          <div class="pfm-fields">
            <!-- Currently Working Here Toggle Switch -->
            <label class="pfm-toggle-row" id="pfm-current-toggle-row">
              <span class="pfm-toggle-label">
                ${icon('checkCircle', 15)}
                <span>I currently work / intern here</span>
              </span>
              <span class="pfm-switch">
                <input type="checkbox" id="pfm-is-current" ${isCurrent ? 'checked' : ''}>
                <span class="pfm-switch-slider"></span>
              </span>
            </label>

            <div class="pfm-grid-2">
              <div class="form-group">
                <label class="pfm-label">Start Period</label>
                <div style="display:flex;gap:6px;">
                  <select class="form-input pfm-input" id="pfm-start-month" style="flex:1;">
                    ${MONTHS.map(m => `<option value="${m}" ${m === startMonth ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                  <select class="form-input pfm-input" id="pfm-start-year" style="flex:1;">
                    ${yearOptions.map(y => `<option value="${y}" ${String(y) === String(startYear) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="form-group" id="pfm-end-wrap" style="${isCurrent ? 'opacity:0.6;pointer-events:none;' : ''}">
                <label class="pfm-label">End Period</label>
                <div style="display:flex;gap:6px;" id="pfm-end-selectors">
                  <select class="form-input pfm-input" id="pfm-end-month" style="flex:1;" ${isCurrent ? 'disabled' : ''}>
                    ${MONTHS.map(m => `<option value="${m}" ${m === (endMonth || 'Dec') ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                  <select class="form-input pfm-input" id="pfm-end-year" style="flex:1;" ${isCurrent ? 'disabled' : ''}>
                    ${yearOptions.map(y => `<option value="${y}" ${String(y) === String(endYear || currentYear) ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Skills Used (Interactive Tags) -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></svg>
            Skills Used in this Role
          </div>
          <div class="pfm-fields">
            <!-- Active tag container -->
            <div class="pfm-skill-tags-box" id="pfm-skill-tags-box">
              <!-- populated by renderSkillsTags() -->
              <input type="text" class="pfm-skill-input" id="pfm-skill-input" placeholder="+ Type to add skill..." list="pfm-skills-dl" autocomplete="off">
              <datalist id="pfm-skills-dl">
                ${SKILL_TAXONOMY.slice(0, 80).map(s => `<option value="${s.canonical}">`).join('')}
              </datalist>
            </div>

            <!-- Quick Recommended Skill Chips -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('plus', 11)} Suggested from Profile & Tech</span>
              <div class="pfm-pills-row" id="pfm-skill-suggestions">
                <!-- populated by renderSkillSuggestions() -->
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Description & Action Verb Bullets -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            Responsibilities & Deliverables
          </div>
          <div class="pfm-fields">
            <!-- Quick bullet starter chips -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('sparkles', 11)} 1-Click Bullet Starters (Click to toggle)</span>
              <div class="pfm-pills-row" id="pfm-bullet-starters">
                ${BULLET_STARTERS.general.slice(0, 4).map(b => `
                  <button type="button" class="pfm-chip-btn pfm-bullet-btn" data-bullet="${b}">
                    ${icon('plus', 11)} ${b.slice(0, 38)}…
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <textarea class="form-input form-textarea pfm-input" name="description" id="pfm-desc-input" rows="3" placeholder="What were your key duties, projects or achievements?">${exp?.description || ''}</textarea>
            </div>
          </div>
        </div>

        <!-- Live Preview -->
        <div class="pfm-section" style="padding-top:0;">
          <div class="pfm-chips-label" style="margin-bottom:6px;">${icon('eye', 12)} Live Timeline Card Preview</div>
          <div class="pfm-preview-card" id="pfm-preview-card">
            <!-- updated in real-time -->
          </div>
        </div>

        <!-- Footer (sticky) -->
        <div class="pfm-footer">
          <p class="pfm-error" id="pfm-error"></p>
          <div class="pfm-footer-actions">
            <button type="button" class="btn btn--ghost pfm-cancel">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn">${SAVE_ICON} ${exp ? 'Save Changes' : 'Add Experience'}</button>
          </div>
        </div>
      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.pfm-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('.pfm-close-btn').onclick = close;
  overlay.querySelector('.pfm-cancel').onclick     = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  // DOM elements
  const formEl          = overlay.querySelector('#pfm-form');
  const roleInput       = overlay.querySelector('#pfm-role-input');
  const companyInput    = overlay.querySelector('#pfm-company-input');
  const descInput       = overlay.querySelector('#pfm-desc-input');
  const isCurrentToggle = overlay.querySelector('#pfm-is-current');
  const endWrap         = overlay.querySelector('#pfm-end-wrap');
  const startMonthEl    = overlay.querySelector('#pfm-start-month');
  const startYearEl     = overlay.querySelector('#pfm-start-year');
  const endMonthEl      = overlay.querySelector('#pfm-end-month');
  const endYearEl       = overlay.querySelector('#pfm-end-year');
  const durationBadge   = overlay.querySelector('#pfm-duration-badge');
  const skillTagsBox    = overlay.querySelector('#pfm-skill-tags-box');
  const skillInput      = overlay.querySelector('#pfm-skill-input');
  const skillSuggRow    = overlay.querySelector('#pfm-skill-suggestions');
  const roleSuggRow     = overlay.querySelector('#pfm-role-suggestions');
  const previewCard     = overlay.querySelector('#pfm-preview-card');

  // ── 1. Role Suggestions Rendering ──
  function renderRoleSuggestions() {
    const roles = ROLE_SUGGESTIONS_BY_TYPE[selectedType] || ROLE_SUGGESTIONS_BY_TYPE['OJT'];
    roleSuggRow.innerHTML = roles.slice(0, 6).map(r => `
      <button type="button" class="pfm-chip-btn ${roleInput.value.toLowerCase() === r.toLowerCase() ? 'pfm-chip-btn--active' : ''}" data-role="${r}">
        ${r}
      </button>
    `).join('');
  }

  roleSuggRow.addEventListener('click', e => {
    const btn = e.target.closest('[data-role]');
    if (!btn) return;
    roleInput.value = btn.dataset.role;
    renderRoleSuggestions();
    renderSkillSuggestions();
    updatePreview();
  });

  // ── 2. Type Pill Click ──
  overlay.querySelector('#pfm-type-grid').addEventListener('click', e => {
    const btn = e.target.closest('.pfm-type-pill');
    if (!btn) return;
    selectedType = btn.dataset.type;
    overlay.querySelector('#pfm-type-val').value = selectedType;
    overlay.querySelectorAll('.pfm-type-pill').forEach(b =>
      b.classList.toggle('pfm-type-pill--active', b.dataset.type === selectedType));
    renderRoleSuggestions();
    updatePreview();
  });

  // ── 3. Active OJT 1-Click Import ──
  const importOjtBtn = overlay.querySelector('#pfm-import-ojt-btn');
  if (importOjtBtn) {
    importOjtBtn.addEventListener('click', () => {
      roleInput.value    = activeOjt.position || 'OJT Trainee';
      companyInput.value = activeOjt.company || '';
      selectedType       = 'OJT';
      overlay.querySelector('#pfm-type-val').value = 'OJT';
      overlay.querySelectorAll('.pfm-type-pill').forEach(b =>
        b.classList.toggle('pfm-type-pill--active', b.dataset.type === 'OJT'));
      
      if (activeOjt.start_date) {
        const p = parseMonthYear(activeOjt.start_date);
        if (p.month) startMonthEl.value = p.month;
        if (p.year)  startYearEl.value  = p.year;
      }
      isCurrentToggle.checked = true;
      isCurrent = true;
      syncCurrentToggle();

      const ojtBullet = 'Completed required OJT industry training hours with high performance rating.';
      if (!descInput.value.includes(ojtBullet)) {
        descInput.value = toggleBulletInText(descInput.value, ojtBullet);
      }
      renderRoleSuggestions();
      updatePreview();
    });
  }

  // ── 4. Toggle Current Work / Timeline ──
  function syncCurrentToggle() {
    isCurrent = isCurrentToggle.checked;
    endWrap.style.opacity = isCurrent ? '0.5' : '1';
    endWrap.style.pointerEvents = isCurrent ? 'none' : 'auto';
    endMonthEl.disabled = isCurrent;
    endYearEl.disabled  = isCurrent;
    updateDuration();
    updatePreview();
  }
  isCurrentToggle.addEventListener('change', syncCurrentToggle);

  function updateDuration() {
    const sMonth = startMonthEl.value;
    const sYear  = startYearEl.value;
    const eMonth = isCurrent ? '' : endMonthEl.value;
    const eYear  = isCurrent ? '' : endYearEl.value;
    durationBadge.textContent = calcDuration(sMonth, sYear, eMonth, eYear, isCurrent);
  }
  startMonthEl.addEventListener('change', () => { updateDuration(); updatePreview(); });
  startYearEl.addEventListener('change',  () => { updateDuration(); updatePreview(); });
  endMonthEl.addEventListener('change',    () => { updateDuration(); updatePreview(); });
  endYearEl.addEventListener('change',     () => { updateDuration(); updatePreview(); });
  updateDuration();

  // ── 5. Interactive Skill Tags ──
  function renderSkillsTags() {
    // Remove existing tags from DOM
    skillTagsBox.querySelectorAll('.pfm-skill-tag').forEach(t => t.remove());

    selectedSkills.forEach((s, idx) => {
      const tag = document.createElement('span');
      tag.className = 'pfm-skill-tag';
      tag.innerHTML = `<span>${s}</span><button type="button" class="pfm-skill-tag-del" data-idx="${idx}" aria-label="Remove">${icon('x', 11)}</button>`;
      skillTagsBox.insertBefore(tag, skillInput);
    });
    renderSkillSuggestions();
    updatePreview();
  }

  function addSkill(name) {
    const clean = (name || '').trim();
    if (!clean) return;
    if (!selectedSkills.some(s => s.toLowerCase() === clean.toLowerCase())) {
      selectedSkills.push(clean);
      renderSkillsTags();
    }
    skillInput.value = '';
  }

  skillTagsBox.addEventListener('click', e => {
    const delBtn = e.target.closest('.pfm-skill-tag-del');
    if (!delBtn) return;
    const idx = parseInt(delBtn.dataset.idx, 10);
    selectedSkills.splice(idx, 1);
    renderSkillsTags();
  });

  skillInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill(skillInput.value);
    } else if (e.key === 'Backspace' && !skillInput.value && selectedSkills.length) {
      selectedSkills.pop();
      renderSkillsTags();
    }
  });

  skillInput.addEventListener('change', () => {
    if (skillInput.value) addSkill(skillInput.value);
  });

  function renderSkillSuggestions() {
    const suggestions = [
      ...profileSkillNames,
      'JavaScript', 'React', 'Git', 'HTML5', 'CSS3', 'PHP', 'MySQL', 'Python', 'Node.js', 'Figma'
    ].filter(s => !selectedSkills.some(x => x.toLowerCase() === s.toLowerCase()));

    const uniqueSugg = Array.from(new Set(suggestions)).slice(0, 8);
    skillSuggRow.innerHTML = uniqueSugg.map(s => `
      <button type="button" class="pfm-chip-btn" data-skill="${s}">
        + ${s}
      </button>
    `).join('');
  }

  skillSuggRow.addEventListener('click', e => {
    const btn = e.target.closest('[data-skill]');
    if (!btn) return;
    addSkill(btn.dataset.skill);
  });

  // ── 6. Bullet Starter Buttons ──
  overlay.querySelector('#pfm-bullet-starters').addEventListener('click', e => {
    const btn = e.target.closest('[data-bullet]');
    if (!btn) return;
    const bullet = btn.dataset.bullet;
    descInput.value = toggleBulletInText(descInput.value, bullet);
    updatePreview();
  });

  // ── 7. Live Preview Card ──
  function updatePreview() {
    const role    = roleInput.value.trim() || 'Role / Position';
    const company = companyInput.value.trim() || 'Company Name';
    const sMonth  = startMonthEl.value;
    const sYear   = startYearEl.value;
    const sPeriod = formatMonthYear(sMonth, sYear);
    const ePeriod = isCurrent ? 'Present' : formatMonthYear(endMonthEl.value, endYearEl.value);
    const periodStr = sPeriod ? `${sPeriod} – ${ePeriod}` : 'Period';
    const desc    = descInput.value.trim();

    previewCard.innerHTML = `
      <div class="pfm-preview-card-header">
        <div>
          <div class="pfm-preview-card-title">${role}</div>
          <div class="pfm-preview-card-sub">
            <span>${company}</span>
            <span class="badge badge--${typeColor[selectedType] || 'neutral'}">${selectedType}</span>
          </div>
        </div>
        <div class="pfm-preview-card-date">${periodStr}</div>
      </div>
      ${desc ? `<div class="pfm-preview-card-desc">${desc}</div>` : ''}
      ${selectedSkills.length ? `
        <div class="pfm-preview-card-skills">
          ${selectedSkills.map(s => `<span class="pfm-preview-card-skill">${s}</span>`).join('')}
        </div>` : ''}
    `;
  }

  roleInput.addEventListener('input', updatePreview);
  companyInput.addEventListener('input', updatePreview);
  descInput.addEventListener('input', updatePreview);

  // Initialize
  renderRoleSuggestions();
  renderSkillsTags();
  updatePreview();

  // ── Form Submit ──
  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl   = overlay.querySelector('#pfm-error');
    const saveBtn = overlay.querySelector('.pfm-save-btn');
    saveBtn.disabled  = true;
    saveBtn.innerHTML = `${SPIN_ICON} Saving…`;

    const startVal = formatMonthYear(startMonthEl.value, startYearEl.value);
    const endVal   = isCurrent ? '' : formatMonthYear(endMonthEl.value, endYearEl.value);

    const data = {
      role: (roleInput.value || '').trim(),
      company: (companyInput.value || '').trim(),
      type: selectedType,
      period_start: startVal,
      period_end: isCurrent ? null : endVal,
      description: (descInput.value || '').trim() || null,
      skills: selectedSkills,
      is_current: isCurrent,
    };

    try {
      if (!data.role || !data.company) throw new Error('Job title and company are required.');
      if (exp) {
        await apiPut(`/student/experience/${exp.id}`, data);
        const idx = EXP.findIndex(e => e.id === exp.id);
        EXP[idx] = { ...EXP[idx], ...data, period: data.period_start + ' – ' + (data.period_end || 'Present') };
      } else {
        const res = await apiPost('/student/experience', data);
        EXP.unshift({ ...data, id: res.id, period: data.period_start + ' – ' + (data.period_end || 'Present') });
      }
      close();
      renderAbout();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} ${exp ? 'Save Changes' : 'Add Experience'}`;
      errEl.textContent = err.message || 'Save failed. Try again.';
    }
  });
}

/* ── Education Modal (Dynamic & Low-Typing) ── */
function openEduModal(edu) {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  const currentYear = new Date().getFullYear();
  const initYearStart = edu?.year_start || String(currentYear - 2);
  const initYearEnd   = edu?.year_end   || '';
  let isCurrent       = edu ? (edu.is_current || !edu.year_end || edu.year_end.toLowerCase() === 'present') : true;

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';

  // Build year dropdown options
  const yearOptions = [];
  for (let y = currentYear + 5; y >= currentYear - 20; y--) {
    yearOptions.push(y);
  }

  // Profile pre-fills
  const userCampus  = P.campus || getState()?.user?.campus || '';
  const userProgram = P.program || P.course || getState()?.user?.course || '';

  overlay.innerHTML = `
    <div class="modal-box pfm-box pfm-box--wide" role="dialog" aria-modal="true">
      <div class="pfm-header">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#8B5CF6,#A78BFA);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
          </div>
          <div>
            <h3 class="pfm-title">${edu ? 'Edit Education' : 'Add Education'}</h3>
            <p class="pfm-subtitle">${edu ? 'Update your academic background' : '1-click CHMSU campus presets & degree acronym expansion'}</p>
          </div>
        </div>
        <button type="button" class="pfm-close-btn" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <form id="pfm-form" class="pfm-form-body" novalidate>

        <!-- Institution & Campus -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            Institution & Campus
          </div>
          <div class="pfm-fields">

            <!-- 1-Click Campus Presets -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('building', 11)} Quick Campus Select</span>
              <div class="pfm-pills-row" id="pfm-campus-pills">
                ${userCampus ? `
                  <button type="button" class="pfm-chip-btn pfm-chip-btn--accent" data-school="Carlos Hilado Memorial State University - ${userCampus} Campus">
                    ${icon('check', 11)} Use My Campus (${userCampus})
                  </button>
                ` : ''}
                ${CHMSU_CAMPUSES.map(c => `
                  <button type="button" class="pfm-chip-btn" data-school="${c.full}">
                    ${c.label}
                  </button>
                `).join('')}
                <button type="button" class="pfm-chip-btn" data-school="Senior High School">
                  Senior High School
                </button>
              </div>
            </div>

            <div class="form-group">
              <label class="pfm-label">School / University <span class="pfm-req">*</span></label>
              <input class="form-input pfm-input" name="school" id="pfm-school-input" required placeholder="Carlos Hilado Memorial State University" value="${edu?.school || ''}" list="pfm-schools-dl" autocomplete="off">
              <datalist id="pfm-schools-dl">
                ${REGIONAL_SCHOOLS.map(s => `<option value="${s}">`).join('')}
              </datalist>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Degree / Program -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            Degree & Program
          </div>
          <div class="pfm-fields">

            <!-- 1-Click Degree Acronym Expansion -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('sparkles', 11)} Quick Degree Acronyms (Click to auto-expand)</span>
              <div class="pfm-pills-row" id="pfm-degree-pills">
                ${userProgram ? `
                  <button type="button" class="pfm-chip-btn pfm-chip-btn--accent" data-degree="${userProgram}">
                    ${icon('check', 11)} Use My Program
                  </button>
                ` : ''}
                ${DEGREE_ACRONYM_MAP.map(d => `
                  <button type="button" class="pfm-chip-btn" data-degree="${d.title}" title="${d.title}">
                    ${d.acronym}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="pfm-label">Degree / Program Title <span class="pfm-req">*</span></label>
              <input class="form-input pfm-input" name="degree" id="pfm-degree-input" required placeholder="e.g. Bachelor of Science in Information Technology" value="${edu?.degree || ''}" list="pfm-degrees-dl" autocomplete="off">
              <datalist id="pfm-degrees-dl">
                ${DEGREE_ACRONYM_MAP.map(d => `<option value="${d.title}">`).join('')}
              </datalist>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Period, Status & Academic Record -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            Period & Academic Record
          </div>
          <div class="pfm-fields">

            <!-- Currently Studying Here Toggle -->
            <label class="pfm-toggle-row" id="pfm-edu-current-toggle-row">
              <span class="pfm-toggle-label">
                ${icon('checkCircle', 15)}
                <span>I am currently enrolled / studying here</span>
              </span>
              <span class="pfm-switch">
                <input type="checkbox" id="pfm-edu-is-current" ${isCurrent ? 'checked' : ''}>
                <span class="pfm-switch-slider"></span>
              </span>
            </label>

            <div class="pfm-grid-3">
              <div class="form-group">
                <label class="pfm-label">Year Start</label>
                <select class="form-input pfm-input" id="pfm-year-start">
                  ${yearOptions.map(y => `<option value="${y}" ${String(y) === String(initYearStart) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>

              <div class="form-group" id="pfm-year-end-wrap" style="${isCurrent ? 'opacity:0.5;pointer-events:none;' : ''}">
                <label class="pfm-label">Year End</label>
                <select class="form-input pfm-input" id="pfm-year-end" ${isCurrent ? 'disabled' : ''}>
                  ${yearOptions.map(y => `<option value="${y}" ${String(y) === String(initYearEnd || currentYear) ? 'selected' : ''}>${y}</option>`).join('')}
                </select>
              </div>

              <div class="form-group">
                <label class="pfm-label">GPA / GWA</label>
                <input class="form-input pfm-input" id="pfm-gpa-input" name="gpa" placeholder="1.50" value="${edu?.gpa || ''}">
              </div>
            </div>

            <!-- Quick GPA chips -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">Quick GPA Scale</span>
              <div class="pfm-pills-row" id="pfm-gpa-pills">
                ${GPA_PRESETS.map(g => `
                  <button type="button" class="pfm-chip-btn" data-gpa="${g}">${g}</button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Honors & Academic Highlights -->
        <div class="pfm-section">
          <div class="pfm-section-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            Honors & Achievements
          </div>
          <div class="pfm-fields">

            <!-- 1-Click Honors Chips -->
            <div class="pfm-chips-group">
              <span class="pfm-chips-label">${icon('award', 11)} 1-Click Honors Bullets (Click to toggle)</span>
              <div class="pfm-pills-row" id="pfm-honors-pills">
                ${HONORS_PRESETS.map(h => `
                  <button type="button" class="pfm-chip-btn" data-honor="${h}">
                    + ${h}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <textarea class="form-input form-textarea pfm-input" id="pfm-edu-desc-input" name="description" rows="3" placeholder="Dean's Lister, President's Lister, Magna Cum Laude, Student Organization Officer…">${edu?.description || ''}</textarea>
            </div>
          </div>
        </div>

        <!-- Live Preview -->
        <div class="pfm-section" style="padding-top:0;">
          <div class="pfm-chips-label" style="margin-bottom:6px;">${icon('eye', 12)} Live Timeline Card Preview</div>
          <div class="pfm-preview-card" id="pfm-edu-preview-card">
            <!-- updated in real-time -->
          </div>
        </div>

        <!-- Footer (sticky) -->
        <div class="pfm-footer">
          <p class="pfm-error" id="pfm-error"></p>
          <div class="pfm-footer-actions">
            <button type="button" class="btn btn--ghost pfm-cancel">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn">${SAVE_ICON} ${edu ? 'Save Changes' : 'Add Education'}</button>
          </div>
        </div>
      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.pfm-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('.pfm-close-btn').onclick = close;
  overlay.querySelector('.pfm-cancel').onclick     = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  // DOM elements
  const formEl          = overlay.querySelector('#pfm-form');
  const schoolInput     = overlay.querySelector('#pfm-school-input');
  const degreeInput     = overlay.querySelector('#pfm-degree-input');
  const isCurrentToggle = overlay.querySelector('#pfm-edu-is-current');
  const yearEndWrap     = overlay.querySelector('#pfm-year-end-wrap');
  const yearStartEl     = overlay.querySelector('#pfm-year-start');
  const yearEndEl       = overlay.querySelector('#pfm-year-end');
  const gpaInput        = overlay.querySelector('#pfm-gpa-input');
  const descInput       = overlay.querySelector('#pfm-edu-desc-input');
  const previewCard     = overlay.querySelector('#pfm-edu-preview-card');

  // ── 1. Campus Pills Click ──
  overlay.querySelector('#pfm-campus-pills').addEventListener('click', e => {
    const btn = e.target.closest('[data-school]');
    if (!btn) return;
    schoolInput.value = btn.dataset.school;
    updatePreview();
  });

  // ── 2. Degree Pills Click ──
  overlay.querySelector('#pfm-degree-pills').addEventListener('click', e => {
    const btn = e.target.closest('[data-degree]');
    if (!btn) return;
    degreeInput.value = btn.dataset.degree;
    updatePreview();
  });

  // ── 3. Toggle Current Studying ──
  function syncCurrentToggle() {
    isCurrent = isCurrentToggle.checked;
    yearEndWrap.style.opacity = isCurrent ? '0.5' : '1';
    yearEndWrap.style.pointerEvents = isCurrent ? 'none' : 'auto';
    yearEndEl.disabled = isCurrent;
    updatePreview();
  }
  isCurrentToggle.addEventListener('change', syncCurrentToggle);

  // ── 4. GPA Pills ──
  overlay.querySelector('#pfm-gpa-pills').addEventListener('click', e => {
    const btn = e.target.closest('[data-gpa]');
    if (!btn) return;
    gpaInput.value = btn.dataset.gpa;
    updatePreview();
  });

  // ── 5. Honors Bullets Toggle ──
  overlay.querySelector('#pfm-honors-pills').addEventListener('click', e => {
    const btn = e.target.closest('[data-honor]');
    if (!btn) return;
    descInput.value = toggleBulletInText(descInput.value, btn.dataset.honor);
    updatePreview();
  });

  // ── 6. Live Preview ──
  function updatePreview() {
    const school = schoolInput.value.trim() || 'School / University Name';
    const degree = degreeInput.value.trim() || 'Degree / Program Title';
    const yStart = yearStartEl.value;
    const yEnd   = isCurrent ? 'Present' : (yearEndEl.value || 'Present');
    const gpa    = gpaInput.value.trim();
    const desc   = descInput.value.trim();

    previewCard.innerHTML = `
      <div class="pfm-preview-card-header">
        <div>
          <div class="pfm-preview-card-title">${school}</div>
          <div class="pfm-preview-card-sub">
            <span>${degree}</span>
            ${gpa ? `<span class="badge badge--neutral">GPA: ${gpa}</span>` : ''}
          </div>
        </div>
        <div class="pfm-preview-card-date">${yStart ? `${yStart} – ${yEnd}` : ''}</div>
      </div>
      ${desc ? `<div class="pfm-preview-card-desc">${desc}</div>` : ''}
    `;
  }

  schoolInput.addEventListener('input', updatePreview);
  degreeInput.addEventListener('input', updatePreview);
  yearStartEl.addEventListener('change', updatePreview);
  yearEndEl.addEventListener('change', updatePreview);
  gpaInput.addEventListener('input', updatePreview);
  descInput.addEventListener('input', updatePreview);

  updatePreview();

  // ── Form Submit ──
  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl   = overlay.querySelector('#pfm-error');
    const saveBtn = overlay.querySelector('.pfm-save-btn');
    saveBtn.disabled  = true;
    saveBtn.innerHTML = `${SPIN_ICON} Saving…`;

    const data = {
      school: (schoolInput.value || '').trim(),
      degree: (degreeInput.value || '').trim(),
      year_start: yearStartEl.value || null,
      year_end: isCurrent ? null : (yearEndEl.value || null),
      gpa: (gpaInput.value || '').trim() || null,
      description: (descInput.value || '').trim() || null,
      is_current: isCurrent,
    };

    try {
      if (!data.school || !data.degree) throw new Error('School and degree are required.');
      if (edu) {
        await apiPut(`/student/education/${edu.id}`, data);
        const idx = EDU.findIndex(e => e.id === edu.id);
        EDU[idx] = { ...EDU[idx], ...data, period: data.year_start + ' – ' + (data.year_end || 'Present') };
      } else {
        const res = await apiPost('/student/education', data);
        EDU.unshift({ ...data, id: res.id, period: data.year_start + ' – ' + (data.year_end || 'Present') });
      }
      close();
      renderAbout();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} ${edu ? 'Save Changes' : 'Add Education'}`;
      errEl.textContent = err.message || 'Save failed. Try again.';
    }
  });
}

/* ── Skill Proficiency Helpers ── */
const SKILL_LEVELS = [
  { key: 'beginner',     label: 'Beginner',     value: 25,  color: '#64748B' },
  { key: 'intermediate', label: 'Intermediate',  value: 50,  color: '#3B82F6' },
  { key: 'advanced',     label: 'Advanced',      value: 75,  color: '#8B5CF6' },
  { key: 'expert',       label: 'Expert',        value: 100, color: '#10B981' },
];
function skillLevelMeta(level) {
  const v = level ?? 50;
  if (v <= 25)  return SKILL_LEVELS[0];
  if (v <= 50)  return SKILL_LEVELS[1];
  if (v <= 75)  return SKILL_LEVELS[2];
  return SKILL_LEVELS[3];
}

/* ── Skill Modal & Taxonomy ── */
const CATEGORY_META = SKILL_CATEGORIES;

function getCategoryMeta(cat) {
  return CATEGORY_META[cat] || {
    key: cat || 'other',
    label: cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : 'Other Skills',
    shortLabel: cat || 'Other',
    icon: icon('sparkles', 15),
    color: '#84CC16',
    bg: 'rgba(132, 204, 22, 0.12)',
  };
}

function openSkillModal(skill) {
  const courseStr = P.program || P.course || P.graduate_course || getState()?.user?.course || EDU[0]?.degree || '';
  const { courseCode: userCourseCode, skills: courseRecSkills } = getSkillsForCourse(courseStr);
  const initCat   = skill?.category || 'recommended';
  const initName  = skill?.name     || '';
  const initLevel = skill?.level    ?? 50;

  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box skm-box" role="dialog" aria-modal="true">
      <!-- ── Header ── -->
      <div class="modal-header skm-header">
        <div class="skm-header-left">
          <div class="skm-header-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
          </div>
          <div>
            <h3 class="skm-title">${skill ? 'Edit Skill' : 'Add a Skill'}</h3>
            <p class="skm-subtitle">${skill ? 'Update your skill details' : 'Pick from the standardized catalog or search synonyms'}</p>
          </div>
        </div>
        <button class="skm-close-btn" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <!-- ── Body: two-column ── -->
      <div class="skm-layout">

        <!-- LEFT: category sidebar -->
        <nav class="skm-sidebar" id="skm-sidebar">
          <button type="button" class="skm-cat-btn ${initCat === 'recommended' ? 'skm-cat-btn--active' : ''}" data-cat="recommended">
            <span class="skm-cat-emoji" style="color:#005930;">${icon('sparkles', 15)}</span>
            <span class="skm-cat-label">${userCourseCode ? `For ${userCourseCode}` : 'Recommended'}</span>
          </button>
          <button type="button" class="skm-cat-btn ${initCat === 'all' ? 'skm-cat-btn--active' : ''}" data-cat="all">
            <span class="skm-cat-emoji">${icon('globe', 15)}</span>
            <span class="skm-cat-label">All Skills</span>
          </button>
          ${Object.entries(CATEGORY_META).map(([cat, m]) => `
            <button type="button" class="skm-cat-btn ${cat === initCat ? 'skm-cat-btn--active' : ''}" data-cat="${cat}">
              <span class="skm-cat-emoji">${m.icon || icon('sparkles', 15)}</span>
              <span class="skm-cat-label">${m.shortLabel || m.label}</span>
            </button>`).join('')}
        </nav>

        <!-- RIGHT: skill picker -->
        <div class="skm-right">

          <!-- Search -->
          <div class="skm-search-wrap">
            <svg class="skm-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input class="skm-search" id="skm-search" type="text" placeholder="Search skills, aliases (e.g. JS, Postgres, Excel)..." autocomplete="off" spellcheck="false">
            <button class="skm-search-clear" id="skm-search-clear" style="display:none;" aria-label="Clear">
              ${icon('x', 12)}
            </button>
          </div>

          <!-- Chip grid -->
          <div class="skm-chip-grid" id="skm-chip-grid"></div>

          <!-- Manual input toggle -->
          <div class="skm-manual-toggle" id="skm-manual-wrap" style="display:none;">
            <span>No standard matches found.</span>
            <button type="button" class="skm-manual-link" id="skm-manual-btn">Add "<span id="skm-manual-query"></span>" manually</button>
          </div>
          <div class="skm-manual-input-wrap" id="skm-manual-input-wrap" style="display:none;">
            <label class="skm-manual-label">Custom skill name</label>
            <div class="skm-manual-row">
              <input class="form-input skm-manual-input" id="skm-manual-input" type="text" placeholder="e.g. Figma Prototyping" maxlength="60">
              <button type="button" class="btn btn--primary btn--sm" id="skm-manual-confirm">Use this</button>
            </div>
          </div>

        </div>
      </div>

      <div class="skm-footer">
        <!-- Selected preview -->
        <div class="skm-preview" id="skm-preview">
          <div class="skm-preview-left">
            <div class="skm-preview-dot" id="skm-preview-dot"></div>
            <div>
              <div class="skm-preview-name" id="skm-preview-name">No skill selected</div>
              <div class="skm-preview-cat" id="skm-preview-cat">Choose a skill above</div>
            </div>
          </div>
        </div>
        <div class="skm-level-wrap">
          <div class="skm-level-header">
            <span class="skm-level-title">Proficiency</span>
            <div class="skm-level-badges" id="skm-level-badges">
              ${SKILL_LEVELS.map(l => `
                <button type="button" class="skm-lvl-badge ${skillLevelMeta(initLevel).key === l.key ? 'skm-lvl-badge--active' : ''}" data-level="${l.value}" data-key="${l.key}">${l.label}</button>
              `).join('')}
            </div>
          </div>
        </div>
        <!-- Actions -->
        <div class="skm-actions">
          <button type="button" class="btn btn--ghost" id="skm-cancel">Cancel</button>
          <button type="button" class="btn btn--primary skm-save-btn" id="skm-save">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            Save Skill
          </button>
        </div>
        <p class="skm-error" id="skm-error"></p>
      </div>
    </div>

    <style>
      /* ── Skill Modal ── */
      .skm-box { max-width: 680px; max-height: 88vh; display:flex; flex-direction:column; overflow:hidden; }

      /* header */
      .skm-header { padding: 18px 22px; border-bottom: 1px solid var(--border-subtle); flex-shrink:0; }
      .skm-header-left { display:flex; align-items:center; gap:14px; }
      .skm-header-icon {
        width:40px; height:40px; border-radius:12px; flex-shrink:0;
        background: linear-gradient(135deg,#005930,#10B981);
        display:flex; align-items:center; justify-content:center; color:#fff;
      }
      .skm-title { font-size:1rem; font-weight:700; color:var(--text-primary); margin:0; }
      .skm-subtitle { font-size:.78rem; color:var(--text-tertiary); margin:2px 0 0; }
      .skm-close-btn {
        margin-left:auto; width:34px; height:34px; border-radius:8px;
        display:flex; align-items:center; justify-content:center;
        background:var(--surface-hover); border:none; cursor:pointer; color:var(--text-secondary);
        flex-shrink:0; transition:background .15s,color .15s;
      }
      .skm-close-btn:hover { background:var(--border-default); color:var(--text-primary); }

      /* two-column body */
      .skm-layout { display:flex; flex:1; overflow:hidden; min-height:0; }

      /* sidebar */
      .skm-sidebar {
        width:180px; flex-shrink:0; padding:12px 8px;
        border-right:1px solid var(--border-subtle);
        display:flex; flex-direction:column; gap:2px; overflow-y:auto;
      }
      .skm-cat-btn {
        display:flex; align-items:center; gap:8px; width:100%;
        padding:8px 10px; border-radius:10px; border:none; cursor:pointer;
        background:transparent; text-align:left;
        font-size:.8rem; color:var(--text-secondary); font-weight:500;
        transition:background .15s,color .15s;
      }
      .skm-cat-btn:hover { background:var(--surface-hover); color:var(--text-primary); }
      .skm-cat-btn--active {
        background:rgba(0,89,48,0.1); color:#005930;
        font-weight:700;
      }
      .skm-cat-emoji { display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; }
      .skm-cat-label { line-height:1.3; }

      /* right panel */
      .skm-right { flex:1; display:flex; flex-direction:column; overflow:hidden; padding:14px 16px; gap:12px; }

      /* search */
      .skm-search-wrap {
        display:flex; align-items:center; gap:8px;
        background:var(--bg-secondary); border:1.5px solid var(--border-default);
        border-radius:10px; padding:8px 12px; transition:border .15s;
      }
      .skm-search-wrap:focus-within { border-color:#005930; background:var(--surface-card); }
      .skm-search-icon { color:var(--text-tertiary); flex-shrink:0; }
      .skm-search {
        flex:1; background:none; border:none; outline:none;
        font-size:.85rem; color:var(--text-primary);
      }
      .skm-search::placeholder { color:var(--text-tertiary); }
      .skm-search-clear {
        background:none; border:none; cursor:pointer;
        color:var(--text-tertiary); display:flex; align-items:center; padding:0;
        border-radius:4px; transition:color .15s;
      }
      .skm-search-clear:hover { color:var(--text-primary); }

      /* chip grid */
      .skm-chip-grid {
        flex:1; overflow-y:auto; display:flex; flex-wrap:wrap;
        gap:7px; align-content:flex-start; padding-right:4px;
      }
      .skm-chip-grid::-webkit-scrollbar { width:4px; }
      .skm-chip-grid::-webkit-scrollbar-thumb { background:var(--border-default); border-radius:99px; }
      .skm-chip {
        display:inline-flex; align-items:center; gap:5px;
        padding:5px 12px; border-radius:999px; font-size:.8rem; font-weight:500;
        border: 1.5px solid var(--border-default); background:var(--surface-card);
        color:var(--text-secondary); cursor:pointer; transition:all .15s; white-space:nowrap;
        user-select:none;
      }
      .skm-chip:hover { border-color:#005930; color:#005930; background:rgba(0,89,48,0.06); }
      .skm-chip--active {
        background:linear-gradient(135deg,#005930,#10B981); color:#fff;
        border-color:transparent; box-shadow:0 2px 8px rgba(0,89,48,.35);
      }
      .skm-chip--active:hover { opacity:.9; color:#fff; }
      .skm-chip-check { display:none; }
      .skm-chip--active .skm-chip-check { display:inline; }
      .skm-chip-alias { font-size:.68rem; opacity:.75; font-style:italic; }

      /* manual */
      .skm-manual-toggle { font-size:.8rem; color:var(--text-tertiary); display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .skm-manual-link { background:none; border:none; cursor:pointer; color:#005930; font-size:.8rem; font-weight:600; text-decoration:underline; text-underline-offset:2px; padding:0; }
      .skm-manual-label { font-size:.78rem; font-weight:600; color:var(--text-secondary); margin-bottom:4px; }
      .skm-manual-row { display:flex; gap:8px; }
      .skm-manual-input { flex:1; font-size:.85rem; }

      /* footer */
      .skm-footer {
        border-top:1px solid var(--border-subtle); flex-shrink:0;
        padding:16px 20px; display:flex; flex-direction:column; gap:14px;
      }
      .skm-preview { display:flex; align-items:center; gap:10px; padding:10px 14px; border-radius:12px; background:var(--bg-secondary); border:1.5px solid var(--border-default); min-height:52px; }
      .skm-preview-left { display:flex; align-items:center; gap:12px; }
      .skm-preview-dot { width:10px; height:10px; border-radius:999px; flex-shrink:0; background: linear-gradient(135deg,#005930,#10B981); opacity:.3; transition:opacity .2s; }
      .skm-preview-dot--active { opacity:1; }
      .skm-preview-name { font-size:.9rem; font-weight:700; color:var(--text-primary); }
      .skm-preview-cat { font-size:.75rem; color:var(--text-tertiary); margin-top:1px; }

      /* level */
      .skm-level-wrap { display:flex; flex-direction:column; gap:6px; }
      .skm-level-header { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
      .skm-level-title { font-size:.78rem; font-weight:700; color:var(--text-secondary); text-transform:uppercase; letter-spacing:.06em; }
      .skm-level-badges { display:flex; flex-wrap:wrap; gap:6px; }
      .skm-lvl-badge { padding:5px 14px; border-radius:999px; font-size:.76rem; font-weight:600; border:1.5px solid var(--border-default); background:var(--surface-card); color:var(--text-secondary); cursor:pointer; transition:all .18s; }
      .skm-lvl-badge:hover { border-color:#005930; color:#005930; background:rgba(0,89,48,0.06); }
      .skm-lvl-badge--active { color:#fff; border-color:transparent; }
      .skm-lvl-badge[data-key="beginner"].skm-lvl-badge--active     { background:#64748B; }
      .skm-lvl-badge[data-key="intermediate"].skm-lvl-badge--active { background:#3B82F6; }
      .skm-lvl-badge[data-key="advanced"].skm-lvl-badge--active     { background:#8B5CF6; }
      .skm-lvl-badge[data-key="expert"].skm-lvl-badge--active       { background:#10B981; }

      /* actions */
      .skm-actions { display:flex; justify-content:flex-end; gap:10px; }
      .skm-save-btn { display:flex; align-items:center; gap:7px; background:#005930; border-color:#005930; color:#fff; }
      .skm-save-btn:hover { background:#004626; }
      .skm-error { color:var(--color-danger,#EF4444); font-size:.8rem; min-height:1em; margin:0; text-align:right; }

      /* dark mode tweak */
      [data-theme="dark"] .skm-chip { background:var(--bg-secondary); }

      @media (max-width: 640px) {
        .skm-box { max-height: 92dvh; }
        .skm-header { padding: 14px 16px; }
        .skm-layout { flex-direction: column; }
        .skm-sidebar {
          width: 100%;
          flex-direction: row;
          overflow-x: auto;
          overflow-y: hidden;
          border-right: none;
          border-bottom: 1px solid var(--border-subtle);
          padding: 8px 12px;
          gap: 6px;
          -webkit-overflow-scrolling: touch;
        }
        .skm-cat-btn {
          width: auto;
          flex-shrink: 0;
          padding: 6px 12px;
          white-space: nowrap;
        }
        .skm-right { padding: 12px; gap: 10px; }
        .skm-footer { padding: 12px 16px; gap: 10px; }
        .skm-actions { flex-wrap: wrap; }
      }
    </style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.skm-box')?.classList.add('modal-box--visible'));

  /* ── helpers ── */
  const close = () => overlay.remove();
  overlay.querySelector('.skm-close-btn').onclick  = close;
  overlay.querySelector('#skm-cancel').onclick     = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  /* ── state ── */
  let selectedCat   = initCat;
  let selectedName  = initName;
  let selectedLevel = initLevel;
  let manualMode    = false;
  let searchQ       = '';

  // Wire proficiency badge buttons
  overlay.querySelector('#skm-level-badges').addEventListener('click', e => {
    const btn = e.target.closest('.skm-lvl-badge');
    if (!btn) return;
    selectedLevel = parseInt(btn.dataset.level, 10);
    overlay.querySelectorAll('.skm-lvl-badge').forEach(b =>
      b.classList.toggle('skm-lvl-badge--active', b === btn));
  });

  /* ── update preview strip ── */
  function updatePreview() {
    const dot  = overlay.querySelector('#skm-preview-dot');
    const name = overlay.querySelector('#skm-preview-name');
    const cat  = overlay.querySelector('#skm-preview-cat');
    if (selectedName) {
      dot.classList.add('skm-preview-dot--active');
      name.textContent = selectedName;
      const meta = getCategoryMeta(selectedCat);
      cat.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;"><span style="display:inline-flex;color:${meta.color || 'currentColor'};">${meta.icon || icon('sparkles', 14)}</span><span>${meta.label}</span></span>`;
    } else {
      dot.classList.remove('skm-preview-dot--active');
      name.textContent = 'No skill selected';
      cat.textContent  = 'Choose a skill above';
    }
  }

  /* ── render chip grid ── */
  function renderChips() {
    const grid    = overlay.querySelector('#skm-chip-grid');
    const manual  = overlay.querySelector('#skm-manual-wrap');
    const manInp  = overlay.querySelector('#skm-manual-input-wrap');
    const q       = searchQ.toLowerCase();

    let items = [];
    if (q) {
      const searchCat = (selectedCat === 'all' || selectedCat === 'recommended') ? null : selectedCat;
      items = searchSkills(q, searchCat, 50);
      if (items.length === 0 && searchCat) {
        items = searchSkills(q, null, 50);
      }
    } else {
      if (selectedCat === 'recommended') {
        items = courseRecSkills.map(s => ({
          canonical: s.canonical,
          slug: s.slug,
          category: s.category,
        }));
      } else if (selectedCat === 'all') {
        items = SKILL_TAXONOMY.slice(0, 60).map(s => ({
          canonical: s.canonical,
          slug: s.slug,
          category: s.category,
        }));
      } else {
        items = SKILL_TAXONOMY
          .filter(s => s.category === selectedCat)
          .map(s => ({
            canonical: s.canonical,
            slug: s.slug,
            category: s.category,
          }));
      }
    }

    if (items.length === 0 && !manualMode) {
      grid.innerHTML  = '';
      manual.style.display = 'flex';
      overlay.querySelector('#skm-manual-query').textContent = searchQ;
    } else {
      manual.style.display = 'none';
    }

    if (!manualMode) {
      manInp.style.display = 'none';
    }

    grid.innerHTML = items.map(it => {
      const isSelected = it.canonical.toLowerCase() === selectedName.toLowerCase();
      const hasAlias = it.matchedAlias && it.matchedAlias.toLowerCase() !== it.canonical.toLowerCase();
      return `
        <button type="button" class="skm-chip ${isSelected ? 'skm-chip--active' : ''}" data-skill="${it.canonical}" data-cat="${it.category}">
          <svg class="skm-chip-check" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          <span>${it.canonical}</span>
          ${hasAlias ? `<span class="skm-chip-alias">(${it.matchedAlias})</span>` : ''}
        </button>`;
    }).join('');

    grid.querySelectorAll('.skm-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedName = btn.dataset.skill;
        if (btn.dataset.cat && selectedCat !== 'all' && selectedCat !== 'recommended' && selectedCat !== btn.dataset.cat) {
          selectedCat = btn.dataset.cat;
          overlay.querySelectorAll('.skm-cat-btn').forEach(b => {
            b.classList.toggle('skm-cat-btn--active', b.dataset.cat === selectedCat);
          });
        }
        manualMode   = false;
        renderChips();
        updatePreview();
      });
    });
  }

  /* ── category sidebar ── */
  overlay.querySelector('#skm-sidebar').addEventListener('click', e => {
    const btn = e.target.closest('.skm-cat-btn');
    if (!btn) return;
    selectedCat  = btn.dataset.cat;
    selectedName = '';
    searchQ      = '';
    manualMode   = false;
    overlay.querySelector('#skm-search').value = '';
    overlay.querySelector('#skm-search-clear').style.display = 'none';
    overlay.querySelector('#skm-manual-input-wrap').style.display = 'none';
    overlay.querySelectorAll('.skm-cat-btn').forEach(b => {
      b.classList.toggle('skm-cat-btn--active', b.dataset.cat === selectedCat);
    });
    renderChips();
    updatePreview();
  });

  /* ── search ── */
  const searchEl   = overlay.querySelector('#skm-search');
  const clearBtn   = overlay.querySelector('#skm-search-clear');
  let searchTimer;
  searchEl.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQ = searchEl.value.trim();
      clearBtn.style.display = searchQ ? 'flex' : 'none';
      manualMode = false;
      renderChips();
    }, 180);
  });
  clearBtn.addEventListener('click', () => {
    searchEl.value = '';
    searchQ        = '';
    clearBtn.style.display = 'none';
    manualMode = false;
    overlay.querySelector('#skm-manual-input-wrap').style.display = 'none';
    renderChips();
  });

  /* ── manual input ── */
  overlay.querySelector('#skm-manual-btn').addEventListener('click', () => {
    const wrap = overlay.querySelector('#skm-manual-input-wrap');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    const inp = overlay.querySelector('#skm-manual-input');
    inp.value = searchQ;
    inp.focus();
    inp.select();
  });

  const applyManualInput = () => {
    const raw = overlay.querySelector('#skm-manual-input').value.trim();
    if (!raw) return;
    const norm = normalizeSkill(raw);
    selectedName = norm.canonical;
    if (norm.isStandard) {
      selectedCat = norm.category;
      overlay.querySelectorAll('.skm-cat-btn').forEach(b => {
        b.classList.toggle('skm-cat-btn--active', b.dataset.cat === selectedCat);
      });
    }
    manualMode   = true;
    renderChips();
    updatePreview();
  };

  overlay.querySelector('#skm-manual-confirm').addEventListener('click', applyManualInput);
  overlay.querySelector('#skm-manual-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyManualInput();
    }
  });

  /* ── save ── */
  overlay.querySelector('#skm-save').addEventListener('click', async () => {
    const errEl = overlay.querySelector('#skm-error');
    if (!selectedName) { errEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;">${icon('alertTriangle', 13)} Please select or enter a skill.</span>`; return; }
    errEl.textContent = '';

    const saveBtn = overlay.querySelector('#skm-save');
    saveBtn.disabled     = true;
    saveBtn.innerHTML    = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:spin .7s linear infinite"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> Saving…`;

    const norm = normalizeSkill(selectedName);
    const finalName = norm.canonical;
    const finalCat = norm.isStandard ? norm.category : ((selectedCat === 'all' || selectedCat === 'recommended') ? 'other' : (selectedCat || 'other'));
    const data = { name: finalName, level: selectedLevel, category: finalCat };

    try {
      if (skill) {
        await apiPut(`/student/skills/${skill.id}`, data);
        const idx = SKL.findIndex(s => s.id === skill.id);
        if (idx >= 0) SKL[idx] = { ...SKL[idx], ...data };
      } else {
        const res = await apiPost('/student/skills', data);
        const existingIdx = SKL.findIndex(s => s.name.toLowerCase() === finalName.toLowerCase());
        if (existingIdx >= 0) {
          SKL[existingIdx] = { ...SKL[existingIdx], ...data, id: res.id || SKL[existingIdx].id };
        } else {
          SKL.push({ ...data, id: res.id, endorsed_count: 0 });
        }
      }
      close();
      renderAbout();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Save Skill`;
      errEl.textContent = err.message || 'Save failed. Try again.';
    }
  });

  /* ── initial render ── */
  renderChips();
  updatePreview();
}

/* ══════════════════════════════════════════════════
   RESUME TAB
   ══════════════════════════════════════════════════ */
function safeArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return val.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [];
}

function groupSkillsForResume(skills) {
  if (!skills || skills.length === 0) return [];

  const catMap = {
    'Languages': [],
    'Frameworks & Libraries': [],
    'Databases & Backend': [],
    'Tools & Platforms': [],
    'Core Competencies': [],
  };

  const lowerCats = {
    frontend: 'Frameworks & Libraries',
    backend: 'Databases & Backend',
    database: 'Databases & Backend',
    databases: 'Databases & Backend',
    languages: 'Languages',
    programming: 'Languages',
    tools: 'Tools & Platforms',
    devops: 'Tools & Platforms',
    mobile: 'Frameworks & Libraries',
    cloud: 'Tools & Platforms',
    soft: 'Core Competencies',
    design: 'Core Competencies',
  };

  let hasCategorized = false;
  skills.forEach(s => {
    const rawCat = (s.category || '').toLowerCase();
    const mapped = lowerCats[rawCat];
    if (mapped) {
      catMap[mapped].push(s.name);
      hasCategorized = true;
    } else if (s.category && s.category !== 'General' && s.category !== 'Other') {
      if (!catMap[s.category]) catMap[s.category] = [];
      catMap[s.category].push(s.name);
      hasCategorized = true;
    }
  });

  if (hasCategorized) {
    const result = [];
    for (const [catName, list] of Object.entries(catMap)) {
      if (list.length > 0) {
        result.push({ label: catName, items: [...new Set(list)].join(', ') });
      }
    }
    const handled = new Set(result.flatMap(r => r.items.split(', ')));
    const unhandled = skills.filter(s => !handled.has(s.name)).map(s => s.name);
    if (unhandled.length > 0) {
      result.push({ label: 'Additional Skills', items: unhandled.join(', ') });
    }
    return result;
  }

  return [{ label: 'Technical & Domain Skills', items: skills.map(s => s.name).join(', ') }];
}

/* ══════════════════════════════════════════════════
   RESUME TAB (EXECUTIVE 1-PAGE ATS FORMAT)
   ══════════════════════════════════════════════════ */
function renderResume() {
  const isAlumni = P.is_alumni || P.status === 'alumni' || P.role === 'graduate' || P.year_level === 'Graduated';
  const typeLabel = P.resume_type === 'summary' ? 'Professional Summary' : (isAlumni ? 'Professional Summary' : 'Career Objective');
  const emptyPrompt = isAlumni
    ? 'No professional summary written yet. Click "Edit Summary" above to highlight your technical background and key project deliverables.'
    : 'No career objective written yet. Click "Edit Objective" above to craft a tailored statement for your target OJT practicum or entry role.';
  const objText   = P.resume_objective || `<em class="text-tertiary">${emptyPrompt}</em>`;

  // Single-line contact details
  const contacts = [];
  if (P.phone) contacts.push(`<span>${P.phone}</span>`);
  if (P.email) contacts.push(`<a href="mailto:${P.email}">${P.email}</a>`);
  if (P.location) contacts.push(`<span>${P.location}</span>`);
  if (P.linkedin_url) {
    const clean = P.linkedin_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    contacts.push(`<a href="https://${clean}" target="_blank" rel="noopener">linkedin.com/${clean.replace(/^linkedin\.com\//, '')}</a>`);
  }
  if (P.github_url) {
    const clean = P.github_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    contacts.push(`<a href="https://${clean}" target="_blank" rel="noopener">github.com/${clean.replace(/^github\.com\//, '')}</a>`);
  }
  if (P.portfolio_url) {
    const clean = P.portfolio_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    contacts.push(`<a href="https://${clean}" target="_blank" rel="noopener">${clean}</a>`);
  }

  // Education list
  let eduList = EDU;
  if ((!eduList || eduList.length === 0) && (P.program || P.course)) {
    eduList = [{
      school: 'Carlos Hilado Memorial State University',
      degree: P.program || P.course || 'Bachelor of Science in Information Technology',
      period: P.year_level ? `${P.year_level} · Expected 2026` : 'Undergraduate',
      gpa: P.gpa || '',
      description: '',
    }];
  }

  // Top 2-3 featured projects to preserve 1-page fit
  const featured = PRJ.filter(p => p.is_featured);
  const resumeProjects = (featured.length >= 2 ? featured : PRJ).slice(0, 3);

  // Grouped skills
  const skillGroups = groupSkillsForResume(SKL);

  tabContent.innerHTML = `
    <div class="animate-fade-in-up">
      
      <!-- Top Action Toolbar (Outside Resume Document) -->
      <div class="resume-toolbar">
        <div class="resume-toolbar__info">
          <span class="resume-toolbar__tag">${icon('fileText', 12)} 1-Page Standard</span>
          <span class="resume-toolbar__desc">Executive single-page ATS-ready format</span>
        </div>
        <div class="resume-toolbar__actions">
          ${isPeerView ? '' : `<button class="btn btn--sm resume-action-btn" id="edit-objective-btn">${icon('edit', 14)} ${isAlumni ? 'Edit Summary' : 'Edit Objective'}</button>`}
          <button class="btn btn--sm resume-action-btn" id="view-resume-btn">${icon('eye', 14)} Fullscreen / Print</button>
          <button class="btn btn--sm resume-download-btn" id="download-resume-btn">${icon('download', 14)} Download PDF</button>
        </div>
      </div>

      <!-- Printable 1-Page Document Paper Canvas -->
      <div class="resume-paper-wrap">
        <div class="resume-card resume-card--onepage" id="resume-card">

          <!-- Executive Header -->
          <div class="resume-doc-header">
            <h1 class="resume-doc-name">${P.name || 'Candidate Name'}</h1>
            <p class="resume-doc-headline">${P.headline || (P.program ? `${P.program} ${isAlumni ? 'Graduate' : 'Student'}` : (isAlumni ? 'IT Graduate' : 'IT Student / OJT Candidate'))}</p>
            <div class="resume-contact-bar">
              ${contacts.join('<span class="resume-sep">•</span>')}
            </div>
          </div>

          <!-- Professional Summary / Objective -->
          <div class="resume-section">
            <div class="resume-section__title">${typeLabel}</div>
            <p class="resume-section__text" id="resume-objective-text">${objText}</p>
          </div>

          <!-- Education -->
          ${eduList && eduList.length > 0 ? `
          <div class="resume-section">
            <div class="resume-section__title">Education</div>
            ${eduList.map(e => `
              <div class="resume-entry">
                <div class="resume-entry__header">
                  <div class="resume-entry__title-group">
                    <strong class="resume-entry__title">${e.degree || 'Bachelor of Science'}</strong>
                    <span class="resume-entry__sub">— ${e.school}</span>
                    ${e.gpa ? `<span class="resume-entry__gpa">· GPA: ${e.gpa}</span>` : ''}
                  </div>
                  <span class="resume-entry__date">${e.period || ''}</span>
                </div>
                ${e.description ? `<p class="resume-entry__desc">${e.description}</p>` : ''}
              </div>`).join('')}
          </div>` : ''}

          <!-- Experience / OJT -->
          ${EXP.length > 0 ? `
          <div class="resume-section">
            <div class="resume-section__title">Experience & Internships</div>
            ${EXP.slice(0, 3).map(e => {
              const eSkills = safeArray(e.skills);
              return `
              <div class="resume-entry">
                <div class="resume-entry__header">
                  <div class="resume-entry__title-group">
                    <strong class="resume-entry__title">${e.role}</strong>
                    <span class="resume-entry__sub">— ${e.company}${e.type ? ` (${e.type})` : ''}</span>
                  </div>
                  <span class="resume-entry__date">${e.period || (e.period_start ? (e.period_start + (e.period_end ? ' – ' + e.period_end : ' – Present')) : '')}</span>
                </div>
                ${e.description ? `<p class="resume-entry__desc">${e.description}</p>` : ''}
                ${eSkills.length ? `<p class="resume-entry__meta"><strong>Key Tools:</strong> ${eSkills.join(', ')}</p>` : ''}
              </div>`;
            }).join('')}
          </div>` : ''}

          <!-- Projects (Curated top 2-3) -->
          ${resumeProjects.length > 0 ? `
          <div class="resume-section">
            <div class="resume-section__title">Technical Projects</div>
            ${resumeProjects.map(p => {
              const tech = safeArray(p.tech_stack);
              return `
              <div class="resume-entry">
                <div class="resume-entry__header">
                  <div class="resume-entry__title-group">
                    <strong class="resume-entry__title">${p.title}</strong>
                    ${p.role ? `<span class="resume-entry__sub">— ${p.role}</span>` : ''}
                    <span class="resume-entry__links">
                      ${p.project_url ? `<a href="${p.project_url}" target="_blank" rel="noopener">[Demo]</a>` : ''}
                      ${p.repo_url ? `<a href="${p.repo_url}" target="_blank" rel="noopener">[Code]</a>` : ''}
                    </span>
                  </div>
                  <span class="resume-entry__date">${p.date_completed || ''}</span>
                </div>
                ${p.description ? `<p class="resume-entry__desc">${p.description}</p>` : ''}
                ${p.outcomes ? `<p class="resume-entry__outcome"><strong>Outcome:</strong> ${p.outcomes}</p>` : ''}
                ${tech.length ? `<p class="resume-entry__meta"><strong>Technologies:</strong> ${tech.join(', ')}</p>` : ''}
              </div>`;
            }).join('')}
          </div>` : ''}

          <!-- Technical Skills (Categorized Inline) -->
          ${skillGroups.length > 0 ? `
          <div class="resume-section">
            <div class="resume-section__title">Technical Skills</div>
            <div class="resume-skills-grid">
              ${skillGroups.map(g => `
                <div class="resume-skill-row">
                  <span class="resume-skill-label">${g.label}:</span>
                  <span class="resume-skill-text">${g.items}</span>
                </div>
              `).join('')}
            </div>
          </div>` : ''}

          <!-- Honors & Certifications -->
          ${ACH.length > 0 ? `
          <div class="resume-section">
            <div class="resume-section__title">Honors & Certifications</div>
            ${ACH.slice(0, 4).map(a => `
              <div class="resume-entry resume-entry--cert">
                <div class="resume-entry__header">
                  <div class="resume-entry__title-group">
                    <strong class="resume-entry__title">${a.title}</strong>
                    ${a.issuer ? `<span class="resume-entry__sub">— ${a.issuer}</span>` : ''}
                    ${a.award_level ? `<span class="resume-entry__badge">${a.award_level}</span>` : ''}
                    ${a.credential_id ? `<span class="resume-entry__cred">ID: ${a.credential_id}</span>` : ''}
                    ${a.credential_url ? `<a href="${a.credential_url}" target="_blank" rel="noopener" class="resume-entry__verify">[Verify]</a>` : ''}
                  </div>
                  <span class="resume-entry__date">${a.date || ''}</span>
                </div>
              </div>`).join('')}
          </div>` : ''}

        </div>
      </div>
    </div>`;

  // View resume preview in new tab with clean single-page layout & print bar
  tabContent.querySelector('#view-resume-btn').onclick = () => {
    const card = tabContent.querySelector('#resume-card');
    if (!card) return;

    const styles = Array.from(document.styleSheets)
      .map(ss => { try { return Array.from(ss.cssRules).map(r => r.cssText).join('\n'); } catch { return ''; } })
      .join('\n');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Resume — ${P.name || 'HireMe'}</title>
  <style>
    ${styles}
    @page { size: A4 portrait; margin: 8mm 10mm; }
    html, body { background: #525659; margin: 0; padding: 20px 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .print-bar { max-width: 800px; margin: 0 auto 16px; display: flex; justify-content: space-between; align-items: center; padding: 10px 18px; background: #1e293b; color: #fff; border-radius: 8px; font-size: 13px; box-shadow: 0 4px 12px rgba(0,0,0,0.25); }
    .print-btn { background: #005930; color: #fff; border: none; padding: 6px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
    .print-btn:hover { background: #00733e; }
    .resume-card { box-shadow: 0 4px 20px rgba(0,0,0,0.3) !important; border: none !important; width: 800px; min-height: 1120px; margin: 0 auto; background: #fff !important; }
    @media print {
      html, body { background: #fff !important; padding: 0 !important; }
      .print-bar { display: none !important; }
      .resume-card { box-shadow: none !important; border: none !important; width: 100% !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <span><strong>1-Page Executive Resume</strong> — A4 Print Preview</span>
    <button class="print-btn" onclick="window.print()">${icon('printer', 14)} Print / Save as PDF</button>
  </div>
  ${card.outerHTML}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url  = URL.createObjectURL(blob);
    const win  = window.open(url, '_blank');
    if (win) win.focus();
  };

  // Edit objective/summary
  if (!isPeerView && tabContent.querySelector('#edit-objective-btn')) {
    const studentTemplate = `Motivated ${P.program || 'Information Technology'} student at Carlos Hilado Memorial State University seeking an On-the-Job Training (OJT) practicum in web and software development. Eager to apply academic competencies and contribute to team deliverables while gaining industry experience.`;
    const gradTemplate = `Results-driven ${P.program || 'Information Technology'} graduate from Carlos Hilado Memorial State University with practical experience building responsive web applications. Proficient in modern engineering workflows, eager to deliver high-impact software solutions.`;

    tabContent.querySelector('#edit-objective-btn').onclick = () => openModal({
      title: `${icon('fileText', 18)} ${isAlumni ? 'Edit Professional Summary' : 'Edit Career Objective'}`,
      body: `
        <p class="modal-error" style="color:var(--color-danger);font-size:.85rem;min-height:1.2em;"></p>
        <div class="form-group">
          <label class="form-label">Format Type</label>
          <select class="form-input form-select" name="resume_type" id="modal-resume-type">
            <option value="objective" ${P.resume_type !== 'summary' ? 'selected' : ''}>Career Objective (Recommended for OJT / Internships)</option>
            <option value="summary"   ${P.resume_type === 'summary' ? 'selected' : ''}>Professional Summary (Recommended for Graduates & Experienced)</option>
          </select>
          <span class="text-xs text-tertiary" style="margin-top:3px;">
            Career objectives focus on your training goals and availability, while professional summaries highlight your technical accomplishments.
          </span>
        </div>
        <div class="form-group">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <label class="form-label" style="margin:0;">Opening Statement (2–3 professional sentences)</label>
            <button type="button" class="btn btn--xs btn--ghost" id="use-resume-template-btn" style="color:var(--color-primary);font-size:0.75rem;padding:2px 8px;">
              ${icon('sparkles', 12)} Use Starter Template
            </button>
          </div>
          <textarea class="form-input form-textarea" id="modal-resume-textarea" name="resume_objective" rows="5" placeholder="Write a tailored professional statement…">${P.resume_objective || ''}</textarea>
        </div>`,
      onMount: (modalEl) => {
        const typeSelect = modalEl.querySelector('#modal-resume-type');
        const textarea   = modalEl.querySelector('#modal-resume-textarea');
        const templateBtn = modalEl.querySelector('#use-resume-template-btn');
        if (templateBtn && textarea && typeSelect) {
          templateBtn.onclick = () => {
            const isSummary = typeSelect.value === 'summary';
            textarea.value = isSummary ? gradTemplate : studentTemplate;
          };
          typeSelect.onchange = () => {
            if (!textarea.value.trim()) {
              textarea.placeholder = typeSelect.value === 'summary' ? gradTemplate : studentTemplate;
            }
          };
        }
      },
      onSave: async (form) => {
        const data = {
          resume_type: formVal(form, 'resume_type'),
          resume_objective: formVal(form, 'resume_objective'),
        };
        await apiPut('/student/resume', data);
        Object.assign(P, data);
        renderResume();
      },
    });
  }

  // PDF download
  tabContent.querySelector('#download-resume-btn').onclick = async () => {
    const btn  = tabContent.querySelector('#download-resume-btn');
    const card = tabContent.querySelector('#resume-card');
    if (!card) return;

    btn.disabled = true;
    btn.innerHTML = `${icon('loader', 14)} Generating PDF…`;

    try {
      const html2pdfMod = await import('html2pdf.js');
      const html2pdf    = html2pdfMod.default;

      const safeName = (P.name || 'Resume').replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, '_');

      card.classList.add('resume-card--exporting');

      await html2pdf()
        .set({
          margin:      [8, 10, 8, 10],
          filename:    `Resume_${safeName}.pdf`,
          image:       { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', letterRendering: true },
          jsPDF:       { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak:   { mode: ['avoid-all', 'css', 'legacy'] },
        })
        .from(card)
        .save();

      card.classList.remove('resume-card--exporting');
    } catch (err) {
      console.error('PDF generation failed:', err);
      card?.classList.remove('resume-card--exporting');
    }

    btn.disabled = false;
    btn.innerHTML = `${icon('download', 14)} Download PDF`;
  };
}

/* ══════════════════════════════════════════════════
   PROJECTS TAB
   ══════════════════════════════════════════════════ */
function renderProjects() {
  tabContent.innerHTML = `
    <div class="animate-fade-in-up">
      <div class="profile-section">
        <div class="profile-section__header">
          <div>
            <h3 class="profile-section__title" style="display:flex;align-items:center;gap:8px;">
              ${icon('folder', 20)} ${isPeerView ? 'Projects' : 'My Projects'}
            </h3>
            <p class="text-tertiary text-xs" style="margin:2px 0 0;">${isPeerView ? 'Academic capstones, internships, client work, and personal open source applications.' : 'Showcase your academic capstones, internships, client work, and personal open source applications.'}</p>
          </div>
          ${isPeerView ? '' : `
          <button class="btn btn--primary btn--sm" id="add-project-btn" style="gap:5px;">
            ${icon('plus', 14)} Add Project
          </button>`}
        </div>

        ${PRJ.length === 0 ? emptyState(isPeerView ? 'No projects added to this portfolio yet.' : 'No projects added yet. Click "Add Project" to showcase your work with verifiable evidence.') : `
        <div class="works-gallery">
          ${PRJ.map((p, i) => {
            const cat = p.category || 'Project';
            const role = p.role || 'Contributor';
            const date = p.date_completed || '';
            const grad = projectGradients[i % projectGradients.length];
            const thumbUrl = p.image_url ? storageUrl(p.image_url) : '';

            return `
            <div class="work-card hover-lift" data-id="${p.id}">
              <div class="work-card__preview" style="background:${thumbUrl ? 'var(--bg-secondary)' : grad};">
                ${thumbUrl
                  ? `<img class="work-card__thumb" src="${thumbUrl}" alt="${p.title}" loading="lazy" onerror="this.onerror=null;this.parentElement.style.background='${grad}';this.remove();" />`
                  : `<div class="work-card__banner-placeholder">
                      <span style="display:inline-flex;opacity:0.92;">${getProjectCatIcon(p.category, 30)}</span>
                      <span style="font-size:0.8rem;font-weight:700;letter-spacing:0.04em;">${cat}</span>
                    </div>`}
                <span class="work-card__cat-pill">${cat}</span>
                ${p.is_featured ? `<span class="work-card__featured-badge">${icon('star', 11)} Featured</span>` : ''}
              </div>

              <div class="work-card__body">
                <div class="work-card__header-row">
                  <h4 class="work-card__title">${p.title}</h4>
                  ${isPeerView ? '' : `
                  <div style="display:flex;gap:4px;flex-shrink:0;">
                    <button class="btn btn--icon btn--xs edit-proj-btn" data-id="${p.id}" title="Edit Project">${icon('edit', 13)}</button>
                    <button class="btn btn--icon btn--xs btn--danger-ghost del-proj-btn" data-id="${p.id}" title="Delete Project">${icon('trash', 13)}</button>
                  </div>`}
                </div>

                <div class="work-card__meta">
                  <span class="work-card__role-pill">${role}</span>
                  ${date ? `<span style="display:inline-flex;align-items:center;gap:3px;color:var(--text-tertiary);">${icon('calendar', 11)} ${date}</span>` : ''}
                </div>

                <p class="work-card__desc">${p.description || '<em class="text-tertiary">No description provided.</em>'}</p>

                ${p.outcomes ? `
                  <div class="work-card__outcomes">
                    ${icon('trendingUp', 14)}
                    <div><strong style="color:var(--text-primary);font-weight:600;">Impact & Outcomes:</strong> ${p.outcomes}</div>
                  </div>` : ''}

                <div class="work-card__tags">
                  ${(p.tech_stack || []).map(t => `<span class="skill-tag skill-tag--sm">${t}</span>`).join('')}
                </div>

                <div class="work-card__footer">
                  <div class="work-card__links">
                    ${p.project_url ? `
                      <a class="btn btn--xs btn--primary" href="${p.project_url}" target="_blank" rel="noopener" style="gap:5px;">
                        ${icon('externalLink', 12)} Live Demo
                      </a>` : ''}
                    ${p.repo_url ? `
                      <a class="btn btn--xs btn--outline" href="${p.repo_url}" target="_blank" rel="noopener" style="gap:5px;">
                        ${icon('github', 12)} Repository
                      </a>` : ''}
                    ${!p.project_url && !p.repo_url ? `<span class="text-tertiary text-xs" style="font-style:italic;">Verified Coursework</span>` : ''}
                  </div>
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>`}
      </div>
    </div>`;

  if (!isPeerView) {
    const addProjBtn = tabContent.querySelector('#add-project-btn');
    if (addProjBtn) addProjBtn.onclick = () => openProjectModal(null);
    tabContent.querySelectorAll('.edit-proj-btn').forEach(b => b.onclick = () => openProjectModal(PRJ.find(p => p.id == b.dataset.id)));
    tabContent.querySelectorAll('.del-proj-btn').forEach(b => b.onclick = () => confirmDelete('Delete this project?', async () => {
      await apiDelete(`/student/projects/${b.dataset.id}`);
      PRJ = PRJ.filter(p => p.id != b.dataset.id);
      renderProjects();
    }));
  }
}

/* ── Add / Edit Project Modal ── */
function openProjectModal(proj) {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  let pendingFile = null;
  let currentImageUrl = proj?.image_url || '';

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box pfm-box" style="max-width:580px;" role="dialog" aria-modal="true">
      <div class="pfm-header">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#005930,#10B981);">
            ${icon('folder', 20)}
          </div>
          <div>
            <h3 class="pfm-title">${proj ? 'Edit Project' : 'Add New Project'}</h3>
            <p class="pfm-subtitle">Showcase verifiable evidence and measurable impact</p>
          </div>
        </div>
        <button class="pfm-close-btn" id="proj-modal-close" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <form id="project-form" class="pfm-form-body" novalidate>
        <!-- Section 1: Identity & Classification -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('sparkles', 12)} Project Identity</span>
          <div class="pfm-fields">
            <div>
              <label class="pfm-label">Project Title <span class="pfm-req">*</span></label>
              <input class="form-input pfm-input" name="title" required placeholder="e.g. HireMe Placement Intelligence System" value="${proj?.title || ''}">
            </div>
            <div class="pfm-grid-2">
              <div>
                <label class="pfm-label">Category</label>
                <select class="form-input pfm-input form-select" name="category">
                  ${PROJECT_CATEGORIES.map(c => `<option value="${c.id}" ${proj?.category === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="pfm-label">Your Contributor Role</label>
                <input class="form-input pfm-input" name="role" list="proj-roles-list" placeholder="e.g. Full-Stack Developer" value="${proj?.role || 'Full-Stack Developer'}">
                <datalist id="proj-roles-list">
                  ${PROJECT_ROLES.map(r => `<option value="${r}"></option>`).join('')}
                </datalist>
              </div>
            </div>
            <div>
              <label class="pfm-label">Completion Date / Timeline</label>
              <input class="form-input pfm-input" name="date_completed" placeholder="e.g. October 2025 or Ongoing" value="${proj?.date_completed || ''}">
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Section 2: Visual Evidence / Screenshot -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('camera', 12)} Visual Evidence & Screenshot</span>
          <div class="pfm-fields">
            <div id="proj-dropzone" class="pfm-dropzone ${currentImageUrl ? 'pfm-dropzone--has-file' : ''}">
              <input type="file" id="proj-file-input" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
              ${currentImageUrl ? `
                <div class="pfm-preview-box">
                  <img class="pfm-preview-img" src="${storageUrl(currentImageUrl)}" id="proj-preview-img" alt="Preview">
                  <button type="button" class="pfm-preview-remove" id="proj-remove-img" title="Remove screenshot">${icon('trash', 14)}</button>
                </div>
                <button type="button" class="btn btn--outline btn--xs" id="proj-change-btn" style="margin-top:8px;">Change Screenshot</button>
              ` : `
                <div id="proj-empty-uploader">
                  <div style="color:var(--color-primary);margin-bottom:4px;">${icon('camera', 26)}</div>
                  <div style="font-size:0.82rem;font-weight:600;color:var(--text-primary);">Upload Project Screenshot / Thumbnail</div>
                  <div class="pfm-hint" style="font-size:0.72rem;">Drag & drop or click to browse (PNG, JPG, WebP up to 4MB)</div>
                </div>
                <div id="proj-loaded-preview" style="display:none;width:100%;">
                  <div class="pfm-preview-box">
                    <img class="pfm-preview-img" id="proj-local-img" alt="Local Preview">
                    <button type="button" class="pfm-preview-remove" id="proj-remove-local" title="Remove screenshot">${icon('trash', 14)}</button>
                  </div>
                </div>
              `}
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Section 3: Technical Details & Impact -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('code', 12)} Technical Scope & Measurable Impact</span>
          <div class="pfm-fields">
            <div>
              <label class="pfm-label">Project Description</label>
              <textarea class="form-input pfm-input form-textarea" name="description" rows="3" placeholder="Explain what problem this project solves, its core architecture, and key features…">${proj?.description || ''}</textarea>
            </div>
            <div>
              <label class="pfm-label">Quantifiable Impact & Outcomes <span class="pfm-hint">(Crucial for recruiters)</span></label>
              <textarea class="form-input pfm-input form-textarea" name="outcomes" rows="2" placeholder="e.g. Deployed to production; processed 1,200 records; automated grading for 4 class sections…">${proj?.outcomes || ''}</textarea>
            </div>
            <div>
              <label class="pfm-label">Tech Stack (comma-separated)</label>
              <input class="form-input pfm-input" id="proj-stack-input" name="tech_stack_raw" placeholder="React, Laravel, MySQL, Tailwind CSS" value="${(proj?.tech_stack || []).join(', ')}">
              <div style="margin-top:6px;font-size:0.7rem;color:var(--text-tertiary);">Quick add:</div>
              <div class="pfm-tag-chips">
                ${QUICK_STACK.map(tech => `<button type="button" class="pfm-tag-pill quick-tag" data-tech="${tech}">+ ${tech}</button>`).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Section 4: Verification Links -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('shieldCheck', 12)} Verification & Live Links</span>
          <div class="pfm-fields">
            <div class="pfm-grid-2">
              <div>
                <label class="pfm-label">Live Demo URL</label>
                <div class="pfm-input-wrap">
                  <span class="pfm-input-prefix">${icon('externalLink', 14)}</span>
                  <input class="form-input pfm-input pfm-input--prefixed" name="project_url" placeholder="https://..." value="${proj?.project_url || ''}">
                </div>
              </div>
              <div>
                <label class="pfm-label">GitHub / Repository URL</label>
                <div class="pfm-input-wrap">
                  <span class="pfm-input-prefix">${icon('github', 14)}</span>
                  <input class="form-input pfm-input pfm-input--prefixed" name="repo_url" placeholder="https://github.com/..." value="${proj?.repo_url || ''}">
                </div>
              </div>
            </div>
            <div class="form-checkbox-group" style="margin-top:4px;">
              <label class="form-checkbox-label" style="font-size:0.8rem;cursor:pointer;">
                <input type="checkbox" name="is_featured" value="1" ${proj?.is_featured ? 'checked' : ''}> Feature this project prominently on my generated resume
              </label>
            </div>
          </div>
        </div>

        <div class="pfm-footer">
          <p class="pfm-error" id="proj-error"></p>
          <div class="pfm-footer-actions">
            <button type="button" class="btn btn--ghost" id="proj-cancel">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn" id="proj-save-btn">
              ${SAVE_ICON} ${proj ? 'Save Changes' : 'Add Project'}
            </button>
          </div>
        </div>
      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.modal-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('#proj-modal-close').onclick = close;
  overlay.querySelector('#proj-cancel').onclick = close;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  // ── Quick tag suggestions ──
  const stackInput = overlay.querySelector('#proj-stack-input');
  overlay.querySelectorAll('.quick-tag').forEach(btn => {
    btn.onclick = () => {
      const tech = btn.dataset.tech;
      const current = stackInput.value.split(',').map(s => s.trim()).filter(Boolean);
      if (!current.includes(tech)) {
        current.push(tech);
        stackInput.value = current.join(', ');
      }
    };
  });

  // ── File upload interactions ──
  const fileInput = overlay.querySelector('#proj-file-input');
  const dropzone  = overlay.querySelector('#proj-dropzone');

  dropzone.addEventListener('click', (e) => {
    if (e.target.closest('#proj-remove-img') || e.target.closest('#proj-remove-local')) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    pendingFile = file;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const emptyBox = overlay.querySelector('#proj-empty-uploader');
      const loadedBox = overlay.querySelector('#proj-loaded-preview');
      const localImg  = overlay.querySelector('#proj-local-img');
      const previewImg = overlay.querySelector('#proj-preview-img');

      if (previewImg) {
        previewImg.src = ev.target.result;
      } else if (emptyBox && loadedBox && localImg) {
        emptyBox.style.display = 'none';
        loadedBox.style.display = 'block';
        localImg.src = ev.target.result;
      }
    };
    reader.readAsDataURL(file);
  });

  const removeExisting = overlay.querySelector('#proj-remove-img');
  if (removeExisting) {
    removeExisting.onclick = (e) => {
      e.stopPropagation();
      currentImageUrl = '';
      pendingFile = null;
      dropzone.innerHTML = `
        <input type="file" id="proj-file-input" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
        <div id="proj-empty-uploader">
          <div style="color:var(--color-primary);margin-bottom:4px;">${icon('camera', 26)}</div>
          <div style="font-size:0.82rem;font-weight:600;color:var(--text-primary);">Upload Project Screenshot / Thumbnail</div>
          <div class="pfm-hint" style="font-size:0.72rem;">Drag & drop or click to browse (PNG, JPG, WebP up to 4MB)</div>
        </div>
        <div id="proj-loaded-preview" style="display:none;width:100%;">
          <div class="pfm-preview-box">
            <img class="pfm-preview-img" id="proj-local-img" alt="Local Preview">
            <button type="button" class="pfm-preview-remove" id="proj-remove-local" title="Remove screenshot">${icon('trash', 14)}</button>
          </div>
        </div>`;
      dropzone.querySelector('#proj-file-input').addEventListener('change', (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        pendingFile = file;
        const reader = new FileReader();
        reader.onload = (re) => {
          dropzone.querySelector('#proj-empty-uploader').style.display = 'none';
          dropzone.querySelector('#proj-loaded-preview').style.display = 'block';
          dropzone.querySelector('#proj-local-img').src = re.target.result;
        };
        reader.readAsDataURL(file);
      });
    };
  }

  const removeLocal = overlay.querySelector('#proj-remove-local');
  if (removeLocal) {
    removeLocal.onclick = (e) => {
      e.stopPropagation();
      pendingFile = null;
      overlay.querySelector('#proj-empty-uploader').style.display = 'block';
      overlay.querySelector('#proj-loaded-preview').style.display = 'none';
    };
  }

  // ── Form submission ──
  overlay.querySelector('#project-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form    = e.target;
    const saveBtn = overlay.querySelector('#proj-save-btn');
    const errEl   = overlay.querySelector('#proj-error');
    errEl.textContent = '';

    const title = formVal(new FormData(form), 'title');
    if (!title) {
      errEl.textContent = 'Project title is required.';
      return;
    }

    saveBtn.disabled  = true;
    saveBtn.innerHTML = `${SPIN_ICON} Saving Project…`;

    try {
      // 1. Upload screenshot if a new file was chosen
      let finalImageUrl = currentImageUrl;
      if (pendingFile) {
        saveBtn.innerHTML = `${SPIN_ICON} Uploading Screenshot…`;
        const uploadForm = new FormData();
        uploadForm.append('image', pendingFile);
        const upRes = await apiUpload('/student/projects/upload-image', uploadForm);
        if (upRes?.image_url) {
          finalImageUrl = upRes.image_url;
        }
      }

      // 2. Prepare payload
      const payload = {
        title,
        category:       formVal(new FormData(form), 'category'),
        role:           formVal(new FormData(form), 'role'),
        date_completed: formVal(new FormData(form), 'date_completed'),
        description:    formVal(new FormData(form), 'description'),
        outcomes:       formVal(new FormData(form), 'outcomes'),
        tech_stack:     formVal(new FormData(form), 'tech_stack_raw').split(',').map(s => s.trim()).filter(Boolean),
        repo_url:       formVal(new FormData(form), 'repo_url'),
        project_url:    formVal(new FormData(form), 'project_url'),
        image_url:      finalImageUrl,
        is_featured:    form.is_featured.checked,
      };

      if (proj) {
        await apiPut(`/student/projects/${proj.id}`, payload);
        const idx = PRJ.findIndex(p => p.id === proj.id);
        PRJ[idx] = { ...PRJ[idx], ...payload };
      } else {
        const res = await apiPost('/student/projects', payload);
        PRJ.unshift({ ...payload, id: res.id });
      }

      close();
      renderProjects();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} ${proj ? 'Save Changes' : 'Add Project'}`;
      errEl.textContent = err.message || 'Failed to save project. Please check your inputs.';
    }
  });
}

/* ══════════════════════════════════════════════════
   ACHIEVEMENTS TAB
   ══════════════════════════════════════════════════ */
function renderAchievements() {
  tabContent.innerHTML = `
    <div class="animate-fade-in-up">
      <div class="profile-section">
        <div class="profile-section__header">
          <div>
            <h3 class="profile-section__title" style="display:flex;align-items:center;gap:8px;">
              ${icon('award', 20)} Achievements & Certifications
            </h3>
            <p class="text-tertiary text-xs" style="margin:2px 0 0;">${isPeerView ? 'Verified credentials, certificates, honors, and competition distinctions.' : 'Add verified credentials, certificates, honors, and competition distinctions to build employer trust.'}</p>
          </div>
          ${isPeerView ? '' : `
          <button class="btn btn--primary btn--sm" id="add-ach-btn" style="gap:5px;">
            ${icon('plus', 14)} Add Achievement
          </button>`}
        </div>

        ${ACH.length === 0 ? emptyState(isPeerView ? 'No achievements or certifications added to this portfolio yet.' : 'No achievements or certifications added yet. Click "Add Achievement" to add verifiable credentials.') : `
        <div class="achievements-grid">
          ${ACH.map(a => {
            const catType = a.type || 'certification';
            const hasProof = Boolean(a.credential_url || a.certificate_url);

            // Resilient icon resolution with type fallbacks
            const iconSvg = (a.icon && icon(a.icon, 22)) || (
              catType === 'certification' ? (icon('certificate', 22) || icon('shieldCheck', 22)) :
              catType === 'competition' ? (icon('trophy', 22) || icon('award', 22)) :
              catType === 'academic' ? icon('graduationCap', 22) :
              icon('award', 22)
            );

            return `
            <div class="achievement-card hover-lift" data-id="${a.id}">
              <div>
                <div class="achievement-card__top">
                  <div class="achievement-card__identity">
                    <div class="achievement-card__icon-wrap achievement-card__icon-wrap--${catType}">
                      ${iconSvg}
                    </div>
                    <div class="achievement-card__labels">
                      <span class="achievement-card__cat-badge achievement-card__cat-badge--${catType}">${catType}</span>
                      ${a.issuer ? `<span class="achievement-card__issuer-line" title="${a.issuer}">${icon('building', 12)} ${a.issuer}</span>` : ''}
                    </div>
                  </div>

                  ${isPeerView ? '' : `
                  <div class="achievement-card__actions">
                    <button class="achievement-card__action-btn edit-ach-btn" data-id="${a.id}" title="Edit Achievement">${icon('edit', 14)}</button>
                    <button class="achievement-card__action-btn achievement-card__action-btn--delete del-ach-btn" data-id="${a.id}" title="Delete Achievement">${icon('trash', 14)}</button>
                  </div>`}
                </div>

                <h4 class="achievement-card__title">${a.title}</h4>

                ${(a.award_level || a.credential_id) ? `
                  <div class="achievement-card__pill-row">
                    ${a.award_level ? `
                      <span class="achievement-card__distinction-badge">
                        ${icon('star', 11)} ${a.award_level}
                      </span>` : ''}
                    ${a.credential_id ? `
                      <span class="achievement-card__id-chip" title="Credential ID">
                        ${icon('shieldCheck', 11)} ${a.credential_id}
                      </span>` : ''}
                  </div>` : ''}

                <p class="achievement-card__desc">${a.description || '<em class="text-tertiary">No additional details provided.</em>'}</p>
              </div>

              <div>
                <div class="achievement-card__meta-row">
                  <span style="display:inline-flex;align-items:center;gap:4px;">
                    ${icon('calendar', 12)} ${a.date ? `Issued ${a.date}` : 'Issued'}
                  </span>
                  <span>•</span>
                  <span>${a.does_not_expire ? 'Permanent' : (a.expires_at ? `Expires ${a.expires_at}` : 'Permanent')}</span>
                </div>

                <div class="achievement-card__proof-bar">
                  <div>
                    ${hasProof ? `
                      <span class="achievement-card__proof-status achievement-card__proof-status--verified">
                        ${icon('checkCircle', 13)} Verified
                      </span>` : `
                      <span class="achievement-card__proof-status achievement-card__proof-status--unverified">
                        ${icon('shield', 12)} Self-Reported
                      </span>`}
                  </div>
                  <div class="achievement-card__proof-buttons">
                    ${a.credential_url ? `
                      <a class="btn btn--outline btn--xs" href="${a.credential_url}" target="_blank" rel="noopener" style="gap:4px;">
                        ${icon('externalLink', 11)} Verify
                      </a>` : ''}
                    ${a.certificate_url ? `
                      <button class="btn btn--primary btn--xs view-cert-btn" data-id="${a.id}" style="gap:4px;">
                        ${icon('fileText', 11)} View Proof
                      </button>` : ''}
                    ${(!hasProof && !isPeerView) ? `
                      <button class="btn btn--ghost btn--xs edit-ach-btn" data-id="${a.id}" style="gap:3px;font-size:0.7rem;color:var(--color-primary);" title="Upload Certificate Proof">
                        + Attach Proof
                      </button>` : ''}
                  </div>
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>`}
      </div>
    </div>`;

  if (!isPeerView) {
    const addAchBtn = tabContent.querySelector('#add-ach-btn');
    if (addAchBtn) addAchBtn.onclick = () => openAchModal(null);
    tabContent.querySelectorAll('.edit-ach-btn').forEach(b => b.onclick = () => openAchModal(ACH.find(a => a.id == b.dataset.id)));
    tabContent.querySelectorAll('.del-ach-btn').forEach(b => b.onclick = () => confirmDelete('Delete this achievement?', async () => {
      await apiDelete(`/student/achievements/${b.dataset.id}`);
      ACH = ACH.filter(a => a.id != b.dataset.id);
      renderAchievements();
    }));
  }
  tabContent.querySelectorAll('.view-cert-btn').forEach(b => b.onclick = () => {
    const item = ACH.find(a => a.id == b.dataset.id);
    if (item) openCertificateViewer(item);
  });
}

/* ── Add / Edit Achievement Modal ── */
function openAchModal(ach) {
  const existing = document.getElementById('portfolio-modal-overlay');
  if (existing) existing.remove();

  let pendingCertFile = null;
  let currentCertUrl = ach?.certificate_url || '';
  const doesNotExpireInit = ach ? Boolean(ach.does_not_expire) : true;

  const overlay = document.createElement('div');
  overlay.id = 'portfolio-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box pfm-box" style="max-width:580px;" role="dialog" aria-modal="true">
      <div class="pfm-header">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#F59E0B,#FCD34D);">
            ${icon('award', 20)}
          </div>
          <div>
            <h3 class="pfm-title">${ach ? 'Edit Achievement & Certification' : 'Add Achievement / Certification'}</h3>
            <p class="pfm-subtitle">Attach official credentials and verifiable documentation</p>
          </div>
        </div>
        <button class="pfm-close-btn" id="ach-modal-close" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <form id="achievement-form" class="pfm-form-body" novalidate>
        <!-- Section 1: Credential Information -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('award', 12)} Credential Information</span>
          <div class="pfm-fields">
            <div>
              <label class="pfm-label">Title / Certificate Name <span class="pfm-req">*</span></label>
              <input class="form-input pfm-input" name="title" required placeholder="e.g. AWS Certified Cloud Practitioner or Dean's Lister" value="${ach?.title || ''}">
            </div>
            <div class="pfm-grid-2">
              <div>
                <label class="pfm-label">Issuing Organization <span class="pfm-req">*</span></label>
                <input class="form-input pfm-input" name="issuer" required placeholder="e.g. Amazon Web Services, CHMSU, DICT" value="${ach?.issuer || ''}">
              </div>
              <div>
                <label class="pfm-label">Category</label>
                <select class="form-input pfm-input form-select" name="type">
                  ${ACH_CATEGORIES.map(c => `<option value="${c.id}" ${ach?.type === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
                </select>
              </div>
            </div>
            <div>
              <label class="pfm-label">Award Level / Scope</label>
              <select class="form-input pfm-input form-select" name="award_level">
                <option value="">Select distinction level…</option>
                ${AWARD_LEVELS.map(lvl => `<option value="${lvl}" ${ach?.award_level === lvl ? 'selected' : ''}>${lvl}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Section 2: Credibility & Proof -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('shieldCheck', 12)} Verifiable Proof & Documentation</span>
          <div class="pfm-fields">
            <div class="pfm-grid-2">
              <div>
                <label class="pfm-label">Credential ID / License No.</label>
                <input class="form-input pfm-input" name="credential_id" placeholder="e.g. AWS-CCP-938210" value="${ach?.credential_id || ''}">
              </div>
              <div>
                <label class="pfm-label">Verification URL</label>
                <div class="pfm-input-wrap">
                  <span class="pfm-input-prefix">${icon('externalLink', 14)}</span>
                  <input class="form-input pfm-input pfm-input--prefixed" name="credential_url" placeholder="https://credly.com/..." value="${ach?.credential_url || ''}">
                </div>
              </div>
            </div>

            <div>
              <label class="pfm-label">Upload Certificate Document / Proof <span class="pfm-hint">(Image or PDF)</span></label>
              <div id="cert-dropzone" class="pfm-dropzone ${currentCertUrl ? 'pfm-dropzone--has-file' : ''}">
                <input type="file" id="cert-file-input" accept="image/jpeg,image/png,image/webp,application/pdf" hidden>
                ${currentCertUrl ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:6px 10px;background:var(--bg-secondary);border-radius:8px;border:1px solid var(--border-default);">
                    <div style="display:flex;align-items:center;gap:8px;font-size:0.8rem;font-weight:600;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;">
                      ${icon('fileText', 16)} <span>Certificate Document Attached</span>
                    </div>
                    <button type="button" class="btn btn--danger-ghost btn--xs" id="cert-remove-btn">${icon('trash', 13)} Remove</button>
                  </div>
                  <button type="button" class="btn btn--outline btn--xs" id="cert-change-btn" style="margin-top:8px;">Replace Document</button>
                ` : `
                  <div id="cert-empty-box">
                    <div style="color:var(--color-warning);margin-bottom:4px;">${icon('award', 26)}</div>
                    <div style="font-size:0.82rem;font-weight:600;color:var(--text-primary);">Click or drag certificate image / PDF here</div>
                    <div class="pfm-hint" style="font-size:0.72rem;">PNG, JPG, WebP, or PDF (up to 5MB)</div>
                  </div>
                  <div id="cert-loaded-preview" style="display:none;width:100%;">
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--bg-secondary);border-radius:8px;">
                      <span id="cert-local-filename" style="font-size:0.78rem;font-weight:600;color:var(--text-primary);"></span>
                      <button type="button" class="btn btn--danger-ghost btn--xs" id="cert-remove-local">${icon('trash', 13)}</button>
                    </div>
                  </div>
                `}
              </div>
            </div>
          </div>
        </div>

        <div class="pfm-divider"></div>

        <!-- Section 3: Validity & Description -->
        <div class="pfm-section">
          <span class="pfm-section-label">${icon('calendar', 12)} Validity & Details</span>
          <div class="pfm-fields">
            <div class="pfm-grid-2">
              <div>
                <label class="pfm-label">Issue Date</label>
                <input class="form-input pfm-input" name="date" placeholder="e.g. Nov 2025" value="${ach?.date || ''}">
              </div>
              <div id="cert-expiry-wrap" style="${doesNotExpireInit ? 'opacity:0.5;pointer-events:none;' : ''}">
                <label class="pfm-label">Expiration Date</label>
                <input class="form-input pfm-input" name="expires_at" id="cert-expiry-input" placeholder="e.g. Nov 2028" value="${ach?.expires_at || ''}" ${doesNotExpireInit ? 'disabled' : ''}>
              </div>
            </div>
            <div class="form-checkbox-group" style="margin-top:2px;">
              <label class="form-checkbox-label" style="font-size:0.8rem;cursor:pointer;">
                <input type="checkbox" id="cert-no-expire" name="does_not_expire" value="1" ${doesNotExpireInit ? 'checked' : ''}> This credential does not expire
              </label>
            </div>
            <div>
              <label class="pfm-label">Description / Criteria Covered</label>
              <textarea class="form-input pfm-input form-textarea" name="description" rows="2" placeholder="Briefly describe what this honor represents or what skills were evaluated…">${ach?.description || ''}</textarea>
            </div>
          </div>
        </div>

        <div class="pfm-footer">
          <p class="pfm-error" id="ach-error"></p>
          <div class="pfm-footer-actions">
            <button type="button" class="btn btn--ghost" id="ach-cancel">Cancel</button>
            <button type="submit" class="btn btn--primary pfm-save-btn" id="ach-save-btn">
              ${SAVE_ICON} ${ach ? 'Save Changes' : 'Add Achievement'}
            </button>
          </div>
        </div>
      </form>
    </div>
    <style>${pfmStyles()}</style>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.modal-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('#ach-modal-close').onclick = close;
  overlay.querySelector('#ach-cancel').onclick = close;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  // ── Expiration toggle ──
  const noExpireCb  = overlay.querySelector('#cert-no-expire');
  const expiryWrap  = overlay.querySelector('#cert-expiry-wrap');
  const expiryInput = overlay.querySelector('#cert-expiry-input');
  noExpireCb.addEventListener('change', () => {
    if (noExpireCb.checked) {
      expiryWrap.style.opacity = '0.5';
      expiryWrap.style.pointerEvents = 'none';
      expiryInput.disabled = true;
      expiryInput.value = '';
    } else {
      expiryWrap.style.opacity = '1';
      expiryWrap.style.pointerEvents = 'auto';
      expiryInput.disabled = false;
    }
  });

  // ── File upload interactions ──
  const certFileInput = overlay.querySelector('#cert-file-input');
  const certDropzone  = overlay.querySelector('#cert-dropzone');

  certDropzone.addEventListener('click', (e) => {
    if (e.target.closest('#cert-remove-btn') || e.target.closest('#cert-remove-local')) return;
    certFileInput.click();
  });

  certFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    pendingCertFile = file;

    const emptyBox   = overlay.querySelector('#cert-empty-box');
    const loadedBox  = overlay.querySelector('#cert-loaded-preview');
    const filenameEl = overlay.querySelector('#cert-local-filename');
    if (emptyBox && loadedBox && filenameEl) {
      emptyBox.style.display = 'none';
      loadedBox.style.display = 'block';
      filenameEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;">${icon('paperclip', 13)} ${escapeHtml(file.name)} (${Math.round(file.size / 1024)} KB)</span>`;
    }
  });

  const removeExistingCert = overlay.querySelector('#cert-remove-btn');
  if (removeExistingCert) {
    removeExistingCert.onclick = (e) => {
      e.stopPropagation();
      currentCertUrl = '';
      pendingCertFile = null;
      certDropzone.innerHTML = `
        <input type="file" id="cert-file-input" accept="image/jpeg,image/png,image/webp,application/pdf" hidden>
        <div id="cert-empty-box">
          <div style="color:var(--color-warning);margin-bottom:4px;">${icon('award', 26)}</div>
          <div style="font-size:0.82rem;font-weight:600;color:var(--text-primary);">Click or drag certificate image / PDF here</div>
          <div class="pfm-hint" style="font-size:0.72rem;">PNG, JPG, WebP, or PDF (up to 5MB)</div>
        </div>
        <div id="cert-loaded-preview" style="display:none;width:100%;">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--bg-secondary);border-radius:8px;">
            <span id="cert-local-filename" style="font-size:0.78rem;font-weight:600;color:var(--text-primary);"></span>
            <button type="button" class="btn btn--danger-ghost btn--xs" id="cert-remove-local">${icon('trash', 13)}</button>
          </div>
        </div>`;
      certDropzone.querySelector('#cert-file-input').addEventListener('change', (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        pendingCertFile = file;
        certDropzone.querySelector('#cert-empty-box').style.display = 'none';
        certDropzone.querySelector('#cert-loaded-preview').style.display = 'block';
        certDropzone.querySelector('#cert-local-filename').innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;">${icon('paperclip', 13)} ${escapeHtml(file.name)} (${Math.round(file.size / 1024)} KB)</span>`;
      });
    };
  }

  // ── Form submission ──
  overlay.querySelector('#achievement-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form    = e.target;
    const saveBtn = overlay.querySelector('#ach-save-btn');
    const errEl   = overlay.querySelector('#ach-error');
    errEl.textContent = '';

    const title  = formVal(new FormData(form), 'title');
    const issuer = formVal(new FormData(form), 'issuer');
    if (!title) {
      errEl.textContent = 'Achievement title is required.';
      return;
    }
    if (!issuer) {
      errEl.textContent = 'Issuing organization is required for credibility.';
      return;
    }

    saveBtn.disabled  = true;
    saveBtn.innerHTML = `${SPIN_ICON} Saving Achievement…`;

    try {
      // 1. Upload certificate proof if a new file was selected
      let finalCertUrl = currentCertUrl;
      if (pendingCertFile) {
        saveBtn.innerHTML = `${SPIN_ICON} Uploading Document…`;
        const certForm = new FormData();
        certForm.append('certificate', pendingCertFile);
        const upRes = await apiUpload('/student/achievements/upload-certificate', certForm);
        if (upRes?.certificate_url) {
          finalCertUrl = upRes.certificate_url;
        }
      }

      // 2. Prepare payload
      const payload = {
        title,
        issuer,
        type:            formVal(new FormData(form), 'type'),
        award_level:     formVal(new FormData(form), 'award_level'),
        credential_id:   formVal(new FormData(form), 'credential_id'),
        credential_url:  formVal(new FormData(form), 'credential_url'),
        certificate_url: finalCertUrl,
        date:            formVal(new FormData(form), 'date'),
        expires_at:      noExpireCb.checked ? null : formVal(new FormData(form), 'expires_at'),
        does_not_expire: noExpireCb.checked,
        description:     formVal(new FormData(form), 'description'),
        icon:            'award',
      };

      if (ach) {
        await apiPut(`/student/achievements/${ach.id}`, payload);
        const idx = ACH.findIndex(a => a.id === ach.id);
        ACH[idx] = { ...ACH[idx], ...payload };
      } else {
        const res = await apiPost('/student/achievements', payload);
        ACH.unshift({ ...payload, id: res.id });
      }

      close();
      renderAchievements();
    } catch (err) {
      saveBtn.disabled  = false;
      saveBtn.innerHTML = `${SAVE_ICON} ${ach ? 'Save Changes' : 'Add Achievement'}`;
      errEl.textContent = err.message || 'Failed to save achievement. Please try again.';
    }
  });
}

/* ── Certificate Document Viewer Lightbox ── */
function openCertificateViewer(ach) {
  const existing = document.getElementById('cert-viewer-overlay');
  if (existing) existing.remove();

  const isPdf = ach.certificate_url?.toLowerCase().endsWith('.pdf');
  const fullUrl = storageUrl(ach.certificate_url);

  const overlay = document.createElement('div');
  overlay.id = 'cert-viewer-overlay';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:720px;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;" role="dialog" aria-modal="true">
      <div class="pfm-header" style="padding:14px 20px;">
        <div class="pfm-header-left">
          <div class="pfm-icon-box" style="background:linear-gradient(135deg,#005930,#10B981);width:36px;height:36px;">
            ${icon('shieldCheck', 18)}
          </div>
          <div>
            <h3 class="pfm-title" style="font-size:0.95rem;">${ach.title}</h3>
            <p class="pfm-subtitle">${ach.issuer || 'Official Credential'} ${ach.credential_id ? `· ID: ${ach.credential_id}` : ''}</p>
          </div>
        </div>
        <button class="pfm-close-btn" id="viewer-close-btn" aria-label="Close">${icon('x', 18)}</button>
      </div>

      <div style="flex:1;overflow:auto;padding:16px;background:#0d1117;display:flex;align-items:center;justify-content:center;min-height:360px;">
        ${isPdf ? `
          <div style="text-align:center;color:#fff;padding:32px;">
            <div style="margin-bottom:12px;color:#94a3b8;display:flex;justify-content:center;">${icon('fileText', 42)}</div>
            <h4 style="color:#fff;margin:0 0 6px;">PDF Certificate Document</h4>
            <p style="color:#94a3b8;font-size:0.85rem;margin-bottom:16px;">This certificate is stored in authentic PDF format.</p>
            <a href="${fullUrl}" target="_blank" rel="noopener" class="btn btn--primary" style="gap:6px;">
              ${icon('download', 14)} Open & Download PDF
            </a>
          </div>
        ` : `
          <img src="${fullUrl}" alt="${ach.title}" style="max-width:100%;max-height:68vh;object-fit:contain;border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,0.4);" />
        `}
      </div>

      <div class="pfm-footer" style="padding:12px 20px;flex-wrap:wrap;gap:10px;">
        <div style="font-size:0.75rem;color:var(--text-secondary);">
          ${ach.award_level ? `Distinction: <strong>${ach.award_level}</strong>` : 'Verified Portfolio Document'}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${ach.credential_url ? `
            <a href="${ach.credential_url}" target="_blank" rel="noopener" class="btn btn--outline btn--sm" style="gap:4px;">
              ${icon('externalLink', 12)} Issuer Verification
            </a>` : ''}
          <a href="${fullUrl}" target="_blank" rel="noopener" download class="btn btn--secondary btn--sm" style="gap:4px;">
            ${icon('download', 12)} Download
          </a>
          <button type="button" class="btn btn--ghost btn--sm" id="viewer-close-footer">Close</button>
        </div>
      </div>
    </div>`;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.querySelector('.modal-box')?.classList.add('modal-box--visible'));

  const close = () => overlay.remove();
  overlay.querySelector('#viewer-close-btn').onclick = close;
  overlay.querySelector('#viewer-close-footer').onclick = close;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
}

/* ══════════════════════════════════════════════════
   MAIN RENDER
   ══════════════════════════════════════════════════ */
export async function renderPortfolio(container, params = {}) {
  storeUser = getState('user') || {};
  const targetId = params?.id ? Number(params.id) : null;
  isPeerView = Boolean(targetId && targetId !== storeUser.id);

  container.innerHTML = `
    <div class="page-enter">
      ${isPeerView ? `
        <div class="portfolio-peer-banner" style="background:var(--bg-elevated);border:1px solid var(--border-default);border-radius:var(--radius-lg);padding:10px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;box-shadow:var(--shadow-xs);">
          <div style="display:flex;align-items:center;gap:10px;">
            <button class="btn btn--secondary btn--sm" id="peer-back-btn" style="gap:6px;font-size:0.8rem;padding:5px 12px;cursor:pointer;">
              ${icon('arrowLeft', 14)} Back to My Portfolio
            </button>
            <div id="peer-banner-name" style="font-size:0.85rem;color:var(--text-secondary);">
              Loading Profile…
            </div>
          </div>
          <span class="badge badge--info" id="peer-banner-badge" style="font-size:0.72rem;padding:3px 10px;text-transform:uppercase;letter-spacing:0.04em;">Peer</span>
        </div>
      ` : ''}

      <!-- Cover -->
      <div class="profile-cover" id="profile-cover">
        <div class="profile-cover__gradient"></div>
      </div>

      <!-- Profile Header -->
      <div class="profile-header">
        <div class="profile-header__top">
          <div class="profile-header__avatar-wrap">
            <div class="profile-header__avatar" id="profile-avatar">
              <span class="profile-header__initials">${isPeerView ? '?' : (storeUser?.initials || '?')}</span>
            </div>
            ${isPeerView ? '' : `
              <label class="profile-header__avatar-edit" title="Change photo">
                ${icon('camera', 14)}
                <input type="file" accept="image/*" id="avatar-upload" hidden>
              </label>
            `}
          </div>
          <div class="profile-header__name-actions">
            <div>
              <h1 class="profile-header__name" id="profile-name">Loading…</h1>
              <p class="profile-header__headline" id="profile-headline">—</p>
            </div>
            <div class="profile-header__actions">
              ${isPeerView ? '' : `<button class="btn btn--primary" id="edit-profile-btn">${icon('edit', 16)} Edit Profile</button>`}
              <button class="btn btn--secondary" id="download-resume-top-btn">${icon('download', 16)} Resume</button>
            </div>
          </div>
        </div>
        <div class="profile-header__bottom">
          <div class="profile-header__meta">
            <span class="profile-header__meta-item">${icon('mapPin', 14)} <span id="profile-location">—</span></span>
            <span class="profile-header__meta-item">${icon('graduationCap', 14)} <span id="profile-program">—</span></span>
          </div>
          <div class="profile-header__links" id="profile-links"></div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="profile-tabs" id="profile-tabs">
        <button class="profile-tabs__item profile-tabs__item--active" data-tab="about">About</button>
        <button class="profile-tabs__item" data-tab="resume">Resume</button>
        <button class="profile-tabs__item" data-tab="projects">Projects</button>
        <button class="profile-tabs__item" data-tab="achievements">Achievements</button>
      </div>

      <!-- Tab Content -->
      <div class="profile-tab-content" id="profile-tab-content">
        <div class="skeleton skeleton--card" style="height:300px;"></div>
      </div>
    </div>`;

  tabContent = container.querySelector('#profile-tab-content');

  // ── Load all portfolio data ──
  let data;
  try {
    data = isPeerView 
      ? await apiGet('/student/portfolio/' + targetId)
      : await apiGet('/student/portfolio');
  } catch {
    tabContent.innerHTML = `<div class="empty-state">${icon('alertCircle',32)}<p class="text-secondary mt-2">Could not load portfolio. Profile may be private or inaccessible.</p></div>`;
    return;
  }

  // Populate module state
  P         = data.profile      || {};
  EDU       = data.education    || [];
  EXP       = data.experience   || [];
  SKL       = data.skills       || [];
  PRJ       = data.projects     || [];
  ACH       = data.achievements || [];
  REQS      = data.requirements || [];
  activeOjt = data.activeOjt    || null;

  // ── Fill header ──
  const avatarEl = container.querySelector('#profile-avatar');
  const initials = (P.name || storeUser?.name || storeUser?.email || '?').trim().split(/\s+/).map(n=>n[0]).join('').toUpperCase().slice(0,2);
  if (P.avatar_url) {
    const photoUrl = storageUrl(P.avatar_url);
    avatarEl.innerHTML = `<img src="${photoUrl}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.onerror=null;this.parentElement.innerHTML='<span class=\'profile-header__initials\'>${initials}</span>';">`;
  } else {
    avatarEl.innerHTML = `<span class="profile-header__initials">${initials}</span>`;
  }

  container.querySelector('#profile-name').textContent = P.name || storeUser?.name || '—';

  // Headline + active OJT badge (suppressed for alumni)
  const isAlumniUser = P.is_alumni || P.status === 'alumni' || P.role === 'graduate' || storeUser?.is_alumni || storeUser?.status === 'alumni' || storeUser?.rawRole === 'graduate' || P.year_level === 'Graduated';
  const headlineEl = container.querySelector('#profile-headline');
  headlineEl.textContent = '';
  const headlineText = document.createTextNode(P.headline || P.program || '—');
  headlineEl.appendChild(headlineText);
  if (activeOjt && !isAlumniUser) {
    const badge = document.createElement('span');
    badge.title = `${activeOjt.position || 'OJT'}${activeOjt.department ? ' · ' + activeOjt.department : ''} at ${activeOjt.company}`;
    badge.style.cssText = [
      'display:inline-flex', 'align-items:center', 'gap:5px',
      'margin-left:10px', 'padding:3px 10px 3px 7px',
      'background:linear-gradient(135deg,#4A6CF7 0%,#6D8DFF 100%)',
      'color:#fff', 'font-size:0.72rem', 'font-weight:700',
      'border-radius:99px', 'letter-spacing:0.02em',
      'box-shadow:0 2px 8px rgba(74,108,247,0.35)',
      'vertical-align:middle', 'cursor:default',
    ].join(';');
    badge.innerHTML = `${icon('briefcase', 12)} Active OJT &nbsp;·&nbsp; ${activeOjt.company}`;
    headlineEl.appendChild(badge);
  } else if (isAlumniUser) {
    const badge = document.createElement('span');
    badge.title = 'Alumni / Graduate';
    badge.style.cssText = [
      'display:inline-flex', 'align-items:center', 'gap:5px',
      'margin-left:10px', 'padding:3px 10px 3px 7px',
      'background:linear-gradient(135deg,#10b981 0%,#059669 100%)',
      'color:#fff', 'font-size:0.72rem', 'font-weight:700',
      'border-radius:99px', 'letter-spacing:0.02em',
      'box-shadow:0 2px 8px rgba(16,185,129,0.35)',
      'vertical-align:middle', 'cursor:default',
    ].join(';');
    badge.innerHTML = `${icon('award', 12)} Alumni`;
    headlineEl.appendChild(badge);
  }

  container.querySelector('#profile-location').textContent = P.location || '—';
  container.querySelector('#profile-program').textContent  = [P.program, P.year_level].filter(Boolean).join(' · ') || '—';

  renderProfileLinks();

  // ── Peer view banner setup ──
  if (isPeerView) {
    const peerNameEl = container.querySelector('#peer-banner-name');
    if (peerNameEl) peerNameEl.innerHTML = `Viewing <strong style="color:var(--text-primary);">${P.name || 'Peer'}</strong>'s Portfolio`;
    const peerBadgeEl = container.querySelector('#peer-banner-badge');
    if (peerBadgeEl) {
      peerBadgeEl.textContent = P.is_alumni ? 'Alumni' : 'Student';
      peerBadgeEl.className = `badge ${P.is_alumni ? 'badge--info' : 'badge--success'}`;
    }
    const peerBackBtn = container.querySelector('#peer-back-btn');
    if (peerBackBtn) {
      peerBackBtn.onclick = () => {
        window.location.hash = '#/portfolio';
      };
    }
  }

  // ── Avatar upload (owner only) ──
  const avatarUploadInput = container.querySelector('#avatar-upload');
  if (!isPeerView && avatarUploadInput) {
    const avatarEditLabel = container.querySelector('.profile-header__avatar-edit');
    avatarUploadInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      // Instant local preview while uploading
      const reader = new FileReader();
      reader.onload = (ev) => {
        avatarEl.innerHTML = `<img src="${ev.target.result}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`;
      };
      reader.readAsDataURL(file);

      // Show uploading state
      if (avatarEditLabel) {
        avatarEditLabel.style.opacity = '0.5';
        avatarEditLabel.style.pointerEvents = 'none';
      }

      try {
        const form = new FormData();
        form.append('avatar', file);
        const res = await apiUpload('/student/avatar', form);

        if (res?.avatar_url) {
          P.avatar_url = res.avatar_url;
          const photoUrl = storageUrl(res.avatar_url);
          avatarEl.innerHTML = `<img src="${photoUrl}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.onerror=null;this.parentElement.innerHTML='<span class=\\'profile-header__initials\\'>${initials}</span>';">`;
          // Push the new photo to sidebar + navbar instantly
          syncAvatarEverywhere(res.avatar_url);
        } else {
          // Revert to initials on failure
          const initials = (P.name || '?').trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);
          avatarEl.innerHTML = `<span class="profile-header__initials">${initials}</span>`;
          alert(res?.message || 'Upload failed. Please try a smaller image (max 5 MB).');
        }
      } catch {
        const initials = (P.name || '?').trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);
        avatarEl.innerHTML = `<span class="profile-header__initials">${initials}</span>`;
        alert('Upload failed. Check your connection and try again.');
      } finally {
        if (avatarEditLabel) {
          avatarEditLabel.style.opacity = '';
          avatarEditLabel.style.pointerEvents = '';
        }
        e.target.value = '';
      }
    });
  }

  // ── Header buttons ──
  const editProfileBtn = container.querySelector('#edit-profile-btn');
  if (!isPeerView && editProfileBtn) {
    editProfileBtn.onclick = () => openEditAboutModal();
  }
  container.querySelector('#download-resume-top-btn').onclick = () => {
    switchTab('resume');
    container.querySelectorAll('.profile-tabs__item').forEach(b => b.classList.toggle('profile-tabs__item--active', b.dataset.tab === 'resume'));
    setTimeout(() => tabContent.querySelector('#download-resume-btn')?.click(), 300);
  };

  // ── Tab switching ──
  const tabRenderers = { about: renderAbout, resume: renderResume, projects: renderProjects, achievements: renderAchievements };
  const tabBar = container.querySelector('#profile-tabs');

  function switchTab(tab) {
    currentTab = tab;
    tabBar.querySelectorAll('.profile-tabs__item').forEach(b => b.classList.toggle('profile-tabs__item--active', b.dataset.tab === tab));
    if (tabRenderers[tab]) tabRenderers[tab]();
  }

  tabBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.profile-tabs__item');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  // Initial render
  renderAbout();

  // ── Reactive Real-Time Event Listeners (Zero Hard Refresh, owner only) ──
  if (!isPeerView) {
    const onRequirementsUpdated = async () => {
      try {
        const res = await apiGet('/student/requirements');
        if (res && Array.isArray(res.requirements)) {
          REQS = res.requirements;
          if (res.requirements_drive_url) {
            P.requirements_drive_url = res.requirements_drive_url;
          }
          if (currentTab === 'about' && tabContent) {
            renderAbout();
          }
        }
      } catch (_) {}
    };

    if (container._reqHandler) {
      window.removeEventListener('hireme:requirements-updated', container._reqHandler);
    }
    container._reqHandler = onRequirementsUpdated;
    window.addEventListener('hireme:requirements-updated', onRequirementsUpdated);
  }
}
