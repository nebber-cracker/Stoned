/* ==========================================================================
   OJT Requirements Assignment & Review Modal — Supervisor Portal
   ========================================================================== */

import { icon } from './icons.js';
import { apiGet, apiPost, apiPut, apiDelete } from '../api/client.js';
import { showConfirmDialog } from './ui-feedback.js';

export function getReqItemName(it) {
  if (!it) return '';
  if (typeof it === 'string') return it.trim();
  return (it.name || it.title || it.label || it.document || '').trim();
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

/**
 * Open modal to assign OJT requirements to one student or batch assign to multiple/all students.
 * Supports personalized supervisor templates, dynamic requirements choices bank, and custom requirements.
 */
export function openAssignRequirementsModal({
  studentId = null,
  studentName = 'Student',
  program = '',
  interestId = null,
  postingId = null,
  masterDriveUrl = '',
  // Batch parameters
  isBatch = false,
  selectedStudents = [],
  filteredStudents = [],
  allStudents = [],
  initialScope = 'selected',
  sectionFilterName = '',
  onAssigned = null,
}) {
  const existing = document.getElementById('sup-req-modal-overlay');
  if (existing) existing.remove();

  const isBatchMode = Boolean(isBatch || selectedStudents.length > 0 || (allStudents.length > 0 && !studentId));
  
  let currentScope = initialScope;
  if (!isBatchMode) {
    currentScope = 'single';
  } else if (currentScope === 'selected' && selectedStudents.length === 0) {
    currentScope = filteredStudents.length > 0 && filteredStudents.length < allStudents.length ? 'filtered' : 'all';
  }

  // Active packet state
  let items = [];
  let customTitle = 'Pre-Deployment OJT Document Packet';
  let customNotes = 'Upload all signed and stamped documents into your designated Google Drive folder. Ensure file sharing is set to "Anyone with the link can view".';
  let customMasterDrive = masterDriveUrl || '';

  if (!customMasterDrive && selectedStudents.length > 0) {
    const sWithDrive = selectedStudents.find(s => s.requirements?.master_drive_url);
    if (sWithDrive) customMasterDrive = sWithDrive.requirements.master_drive_url;
  }

  // Default due date to +14 days from now
  let customDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  let skipVerified = true;

  // Personalized Templates & Catalog state
  let savedTemplates = [];
  let catalogCategories = [];
  let catalogAll = [];
  let activeCategory = 'all';
  let catalogSearch = '';
  let selectedTemplateId = '';
  let showSaveTemplateDialog = false;
  let isLoadingData = true;

  const overlay = document.createElement('div');
  overlay.id = 'sup-req-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center;
    z-index: 10000; padding: 16px;
  `;

  function resolveTargetStudents() {
    if (!isBatchMode) {
      return [{ id: studentId, name: studentName, course: program }];
    }
    if (currentScope === 'selected') {
      return selectedStudents;
    }
    if (currentScope === 'filtered') {
      return filteredStudents.length > 0 ? filteredStudents : allStudents;
    }
    return allStudents;
  }

  function getFilteredCatalogItems() {
    let pool = [];
    if (activeCategory === 'all') {
      pool = [...catalogAll];
    } else {
      const cat = catalogCategories.find(c => c.key === activeCategory);
      pool = cat ? [...cat.items] : [];
    }

    if (catalogSearch.trim()) {
      const q = catalogSearch.toLowerCase().trim();
      pool = pool.filter(name => name.toLowerCase().includes(q));
    }
    return pool;
  }

  function renderModalShell() {
    const targetStudents = resolveTargetStudents();
    const targetCount = targetStudents.length;

    // Count verified trainees in current target
    const verifiedInTarget = targetStudents.filter(s => {
      const r = s.requirements;
      return r && (r.status === 'verified' || r.is_verified);
    }).length;

    overlay.innerHTML = `
      <div style="background:var(--bg-card, #fff);border:1px solid var(--border-default, #e2e8f0);border-radius:14px;max-width:${isBatchMode ? '680px' : '620px'};width:100%;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 24px 50px rgba(0,0,0,0.24);overflow:hidden;animation:sup-modal-in .18s ease-out;">
        
        <!-- Header -->
        <div style="padding:16px 22px;border-bottom:1px solid var(--border-default, #e2e8f0);display:flex;align-items:flex-start;justify-content:space-between;background:linear-gradient(135deg, rgba(0,89,48,0.06) 0%, rgba(2,132,199,0.04) 100%);">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:42px;height:42px;border-radius:10px;background:rgba(0,89,48,0.12);color:#005930;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${icon('clipboardCheck', 22)}
            </div>
            <div>
              <h3 style="margin:0;font-size:1.12rem;font-weight:700;color:var(--text-primary, #0f172a);">
                ${isBatchMode ? 'Batch Assign OJT Requirement Packet' : 'Assign OJT Requirements'}
              </h3>
              <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-secondary, #64748b);">
                ${isBatchMode
                  ? `CHMSU OJT Practicum &middot; Dispatch to <strong>${targetCount}</strong> student${targetCount !== 1 ? 's' : ''}`
                  : `Target: <strong>${escapeHtml(studentName)}</strong> ${program ? `&middot; ${escapeHtml(program)}` : ''}`
                }
              </p>
            </div>
          </div>
          <button type="button" id="sup-req-close" style="background:none;border:none;cursor:pointer;color:var(--text-secondary, #64748b);padding:4px;" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <!-- Form Body -->
        <form id="sup-req-form" style="padding:18px 22px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:15px;">
          
          ${isBatchMode ? `
            <!-- Batch Audience Scope Selector -->
            <div>
              <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);margin-bottom:6px;text-transform:uppercase;letter-spacing:0.03em;">
                Target Student Scope
              </label>
              <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:8px;">
                <label style="display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid ${currentScope === 'selected' ? 'var(--color-primary)' : 'var(--border-default)'};border-radius:8px;background:${currentScope === 'selected' ? 'var(--color-primary-bg)' : 'var(--bg-elevated)'};color:var(--text-primary);cursor:pointer;font-size:0.8rem;">
                  <input type="radio" name="scope" value="selected" ${currentScope === 'selected' ? 'checked' : ''} ${selectedStudents.length === 0 ? 'disabled' : ''} />
                  <span><strong>Selected</strong> (${selectedStudents.length})</span>
                </label>
                <label style="display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid ${currentScope === 'filtered' ? 'var(--color-primary)' : 'var(--border-default)'};border-radius:8px;background:${currentScope === 'filtered' ? 'var(--color-primary-bg)' : 'var(--bg-elevated)'};color:var(--text-primary);cursor:pointer;font-size:0.8rem;">
                  <input type="radio" name="scope" value="filtered" ${currentScope === 'filtered' ? 'checked' : ''} />
                  <span><strong>Filtered</strong> (${filteredStudents.length > 0 ? filteredStudents.length : allStudents.length})</span>
                </label>
                <label style="display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid ${currentScope === 'all' ? 'var(--color-primary)' : 'var(--border-default)'};border-radius:8px;background:${currentScope === 'all' ? 'var(--color-primary-bg)' : 'var(--bg-elevated)'};color:var(--text-primary);cursor:pointer;font-size:0.8rem;">
                  <input type="radio" name="scope" value="all" ${currentScope === 'all' ? 'checked' : ''} />
                  <span><strong>All Section</strong> (${allStudents.length})</span>
                </label>
              </div>
            </div>

            <!-- Skip verified toggle -->
            ${verifiedInTarget > 0 ? `
              <div style="padding:10px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="font-size:0.78rem;color:#15803d;display:flex;align-items:center;gap:6px;">
                  ${icon('shieldCheck', 16)}
                  <span><strong>${verifiedInTarget}</strong> student(s) in this scope are already <strong>Verified</strong>.</span>
                </div>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.75rem;color:#14532d;cursor:pointer;font-weight:600;">
                  <input type="checkbox" id="sup-req-skip-verified" ${skipVerified ? 'checked' : ''} />
                  Skip verified (Recommended)
                </label>
              </div>
            ` : ''}
          ` : ''}

          <!-- Personalized Template Selector & Actions -->
          <div style="background:var(--bg-secondary, #f8fafc);border:1px solid var(--border-default, #e2e8f0);border-radius:10px;padding:12px 14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
              <label style="font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);text-transform:uppercase;letter-spacing:0.03em;display:flex;align-items:center;gap:6px;">
                ${icon('clipboardList', 15)} <span>Personalized Template</span>
              </label>
              <div id="sup-tmpl-actions" style="display:flex;align-items:center;gap:6px;">
                <button type="button" id="sup-tmpl-update-btn" class="btn btn--ghost btn--xs" style="display:${selectedTemplateId ? 'inline-flex' : 'none'};color:#0284c7;font-size:0.72rem;padding:3px 8px;gap:4px;" title="Save changes to this template">
                  ${icon('squarePen', 12)} Update Template
                </button>
                <button type="button" id="sup-tmpl-delete-btn" class="btn btn--ghost btn--xs" style="display:${selectedTemplateId ? 'inline-flex' : 'none'};color:#dc2626;font-size:0.72rem;padding:3px 8px;gap:4px;" title="Delete this template">
                  ${icon('x', 12)} Delete
                </button>
                <button type="button" id="sup-tmpl-new-toggle-btn" class="btn btn--outline btn--xs" style="font-size:0.72rem;padding:4px 10px;gap:4px;color:var(--color-primary);border-color:rgba(0,89,48,0.35);background:var(--bg-elevated);font-weight:600;">
                  ${icon('plus', 12)} Save as New Template
                </button>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:8px;">
              <select id="sup-req-template-select" class="form-select" style="flex:1;padding:7px 32px 7px 12px;font-size:0.84rem;border-radius:8px;border:1px solid var(--border-default);background:var(--bg-elevated);">
                <option value="">-- Custom Packet (No Template) --</option>
                ${savedTemplates.map(t => `
                  <option value="${t.id}" ${String(selectedTemplateId) === String(t.id) ? 'selected' : ''}>
                    ${escapeHtml(t.name)} &middot; (${Array.isArray(t.items) ? t.items.length : 0} documents)
                  </option>
                `).join('')}
              </select>
            </div>

            <!-- Inline Save New Template Box -->
            <div id="sup-tmpl-save-box" style="display:${showSaveTemplateDialog ? 'flex' : 'none'};flex-wrap:wrap;margin-top:10px;padding:10px 12px;background:var(--bg-elevated);border:1px solid var(--border-default);border-radius:8px;align-items:center;gap:8px;box-shadow:var(--shadow-xs);">
              <input type="text" id="sup-tmpl-name-input" class="form-input" placeholder="Template Name (e.g. BSIT Pre-Deployment 2026)..." style="flex:1;min-width:180px;padding:6px 10px;font-size:0.8rem;" />
              <button type="button" id="sup-tmpl-save-confirm" class="btn btn--primary btn--xs" style="background:#005930;border-color:#005930;color:#fff;padding:6px 12px;font-size:0.75rem;font-weight:600;white-space:nowrap;">
                Save Template
              </button>
              <button type="button" id="sup-tmpl-save-cancel" class="btn btn--ghost btn--xs" style="font-size:0.75rem;padding:6px 8px;">
                Cancel
              </button>
            </div>
          </div>

          <!-- Packet Title -->
          <div>
            <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);margin-bottom:6px;">
              Packet Title <span style="color:#dc2626;">*</span>
            </label>
            <input type="text" id="sup-req-title" class="form-input" value="${escapeHtml(customTitle)}" required style="width:100%;padding:8px 12px;font-size:0.86rem;border-radius:8px;border:1px solid var(--border-default, #cbd5e1);" placeholder="e.g. Pre-Deployment OJT Document Packet" />
          </div>

          <!-- Unified Master Google Drive Folder Link -->
          <div>
            <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);margin-bottom:4px;">
              Unified Section / Batch Google Drive Folder Link <span style="color:#dc2626;">*</span>
            </label>
            <div style="position:relative;">
              <input type="url" id="sup-req-master-drive" class="form-input" placeholder="https://drive.google.com/drive/folders/..." value="${escapeHtml(customMasterDrive)}" style="width:100%;padding:8px 12px;font-size:0.84rem;border-radius:8px;border:1px solid var(--border-default);background:var(--bg-elevated);" required />
            </div>
            <p style="font-size:0.72rem;color:#0284c7;margin:4px 0 0;line-height:1.4;">
              Students will open this folder and create their personal trainee subfolder inside it. (Folder access should be <strong>"Anyone with link can edit"</strong>).
            </p>
          </div>

          <!-- Dynamic Requirements Choices Bank -->
          <div style="background:var(--bg-elevated);border:1px solid var(--border-default);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div>
                <div style="font-size:0.76rem;font-weight:700;color:var(--text-primary);text-transform:uppercase;letter-spacing:0.03em;display:flex;align-items:center;gap:6px;">
                  ${icon('grid', 14)} <span>Requirement Choices Bank</span>
                </div>
                <div style="font-size:0.71rem;color:var(--text-secondary);margin-top:2px;">
                  Click any requirement to dynamically add or remove it from your packet.
                </div>
              </div>
              
              <!-- Search inside catalog -->
              <div style="position:relative;min-width:160px;max-width:240px;flex:1;">
                <input type="text" id="sup-req-search" class="form-input" placeholder="Search choices..." value="${escapeHtml(catalogSearch)}" style="width:100%;padding:5px 24px 5px 26px;font-size:0.76rem;border-radius:6px;" />
                <span style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:var(--text-tertiary);pointer-events:none;display:flex;">
                  ${icon('search', 12)}
                </span>
                <button type="button" id="sup-req-search-clear" style="display:${catalogSearch ? 'flex' : 'none'};position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--text-tertiary);cursor:pointer;padding:2px;">
                  ${icon('x', 12)}
                </button>
              </div>
            </div>

            <!-- Category Filter Pills -->
            <div id="sup-category-pills" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;border-bottom:1px solid var(--border-subtle);padding-bottom:8px;">
              <!-- Injected by renderCategories() -->
            </div>

            <!-- Items Chips Grid -->
            <div id="sup-catalog-chips-container" style="display:flex;flex-wrap:wrap;gap:6px;max-height:135px;overflow-y:auto;padding:2px 1px;">
              <!-- Injected by renderChips() -->
            </div>
          </div>

          <!-- Add Specific / Custom Requirement -->
          <div style="background:var(--bg-surface);border:1px dashed var(--border-strong);border-radius:10px;padding:12px 14px;">
            <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.03em;">
              Add Specific / Personalized Requirement
            </label>
            <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;">
              <input type="text" id="sup-req-new-item" class="form-input" placeholder="Type a specific document (e.g. Drug Test Result, SSS E-1)..." style="flex:1;min-width:180px;padding:7px 10px;font-size:0.8rem;" />
              <button type="button" id="sup-req-add-item-btn" class="btn btn--outline btn--sm" style="font-size:0.75rem;padding:7px 12px;gap:5px;color:var(--color-primary);border-color:rgba(0,89,48,0.4);font-weight:600;white-space:nowrap;background:var(--bg-elevated);">
                ${icon('plus', 12)} Add to Packet
              </button>
            </div>
          </div>

          <!-- Active Checklist Items -->
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <label id="sup-req-items-count-label" style="font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);text-transform:uppercase;letter-spacing:0.03em;">
                Active Packet Checklist (${items.length})
              </label>
              <button type="button" id="sup-req-clear-all-btn" class="btn btn--ghost btn--xs" style="font-size:0.7rem;color:#dc2626;padding:2px 6px;">
                Clear Checklist
              </button>
            </div>
            
            <div id="sup-req-items-list" style="display:flex;flex-direction:column;gap:6px;max-height:155px;overflow-y:auto;padding:8px 10px;border:1px solid var(--border-default, #e2e8f0);border-radius:8px;background:var(--bg-secondary, #f8fafc);">
              <!-- Injected by renderChecklist() -->
            </div>
          </div>

          <!-- Due Date -->
          <div>
            <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary, #1e293b);margin-bottom:6px;">
              Submission Deadline (Due Date)
            </label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <input type="date" id="sup-req-due" class="form-input" value="${customDueDate}" style="width:auto;min-width:155px;padding:6px 10px;font-size:0.84rem;" />
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn btn--ghost btn--xs quick-due" data-days="7" style="font-size:0.7rem;padding:3px 7px;">+7d</button>
                <button type="button" class="btn btn--ghost btn--xs quick-due" data-days="14" style="font-size:0.7rem;padding:3px 7px;">+14d</button>
                <button type="button" class="btn btn--ghost btn--xs quick-due" data-days="30" style="font-size:0.7rem;padding:3px 7px;">+30d</button>
              </div>
            </div>
          </div>

          <!-- Instructions / Remarks -->
          <div>
            <label style="display:block;font-size:0.76rem;font-weight:700;color:var(--text-primary);margin-bottom:6px;">
              Instructions / Notes for Trainees
            </label>
            <textarea id="sup-req-notes" class="form-textarea" rows="2" style="padding:8px 10px;font-size:0.82rem;min-height:68px;" placeholder="Optional guidelines for trainees...">${escapeHtml(customNotes)}</textarea>
          </div>

          <!-- Notification preview alert -->
          <div style="padding:10px 12px;background:rgba(2,132,199,0.06);border:1px solid rgba(2,132,199,0.22);border-radius:8px;display:flex;align-items:flex-start;gap:8px;font-size:0.75rem;color:#0369a1;">
            <span style="color:#0284c7;flex-shrink:0;margin-top:1px;">${icon('bell', 14)}</span>
            <span>
              ${isBatchMode
                ? `Assigning this packet will immediately dispatch in-app notifications & checklists to <strong>${targetCount} trainees</strong>.`
                : `Assigning this packet will immediately dispatch an in-app notification & checklist reminder to <strong>${escapeHtml(studentName)}</strong>.`
              }
            </span>
          </div>

          <p id="sup-req-error" style="color:#dc2626;font-size:0.78rem;margin:0;display:none;"></p>

          <!-- Footer -->
          <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:12px;border-top:1px solid var(--border-default, #e2e8f0);">
            <button type="button" id="sup-req-cancel" class="btn btn--outline btn--sm">Cancel</button>
            <button type="submit" id="sup-req-submit-btn" class="btn btn--primary btn--sm" style="background:#005930;border-color:#005930;color:#fff;gap:6px;font-weight:600;">
              ${icon('send', 13)} ${isBatchMode ? `Dispatch Packet to ${targetCount} Trainee${targetCount !== 1 ? 's' : ''}` : 'Assign & Notify Student'}
            </button>
          </div>

        </form>
      </div>
    `;

    bindEvents();
    renderCategories();
    renderChips();
    renderChecklist();
  }

  function renderCategories() {
    const container = overlay.querySelector('#sup-category-pills');
    if (!container) return;

    let html = `
      <button type="button" class="sup-cat-pill" data-cat="all" style="font-size:0.72rem;padding:3px 9px;border-radius:99px;border:1px solid ${activeCategory === 'all' ? '#005930' : '#e2e8f0'};background:${activeCategory === 'all' ? '#005930' : '#fff'};color:${activeCategory === 'all' ? '#fff' : '#475569'};cursor:pointer;font-weight:600;">
        All Choices (${catalogAll.length})
      </button>
    `;

    catalogCategories.forEach(cat => {
      const isAct = activeCategory === cat.key;
      html += `
        <button type="button" class="sup-cat-pill" data-cat="${cat.key}" style="font-size:0.72rem;padding:3px 9px;border-radius:99px;border:1px solid ${isAct ? '#005930' : '#e2e8f0'};background:${isAct ? '#005930' : '#fff'};color:${isAct ? '#fff' : '#475569'};cursor:pointer;font-weight:600;">
          ${escapeHtml(cat.category)} (${cat.items.length})
        </button>
      `;
    });

    container.innerHTML = html;

    container.querySelectorAll('.sup-cat-pill').forEach(btn => {
      btn.onclick = () => {
        activeCategory = btn.dataset.cat;
        renderCategories();
        renderChips();
      };
    });
  }

  function renderChips() {
    const container = overlay.querySelector('#sup-catalog-chips-container');
    if (!container) return;

    if (isLoadingData) {
      container.innerHTML = `<span style="font-size:0.75rem;color:#64748b;display:flex;align-items:center;gap:6px;padding:8px 4px;">${icon('loader', 14)} Loading choices catalog & templates...</span>`;
      return;
    }

    const filtered = getFilteredCatalogItems();
    if (!filtered.length) {
      container.innerHTML = `<span style="font-size:0.74rem;color:#94a3b8;padding:8px 4px;">No matching documents in this category. You can add a custom document below.</span>`;
      return;
    }

    container.innerHTML = filtered.map(docName => {
      const isSelected = items.some(it => getReqItemName(it).toLowerCase() === docName.toLowerCase());
      return `
        <button type="button" class="sup-choice-chip" data-name="${escapeHtml(docName)}" style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;font-size:0.74rem;cursor:pointer;transition:all .15s ease;border:${isSelected ? '1.5px solid #005930' : '1px solid #cbd5e1'};background:${isSelected ? 'rgba(0,89,48,0.1)' : '#ffffff'};color:${isSelected ? '#005930' : '#334155'};font-weight:${isSelected ? '700' : '500'};">
          ${isSelected ? icon('check', 11) : icon('plus', 11)}
          <span>${escapeHtml(docName)}</span>
        </button>
      `;
    }).join('');

    container.querySelectorAll('.sup-choice-chip').forEach(chip => {
      chip.onclick = () => {
        const docName = chip.dataset.name;
        const existingIdx = items.findIndex(it => getReqItemName(it).toLowerCase() === docName.toLowerCase());
        if (existingIdx >= 0) {
          items.splice(existingIdx, 1);
        } else {
          items.push(docName);
        }
        renderChips();
        renderChecklist();
      };
    });
  }

  function renderChecklist() {
    const listEl = overlay.querySelector('#sup-req-items-list');
    const countLabel = overlay.querySelector('#sup-req-items-count-label');
    if (countLabel) {
      countLabel.textContent = `Active Packet Checklist (${items.length})`;
    }
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:16px 8px;color:#94a3b8;font-size:0.78rem;">
          No requirements in checklist yet. Click choices above or type a custom document to build your packet.
        </div>
      `;
      return;
    }

    listEl.innerHTML = items.map((it, idx) => {
      const name = getReqItemName(it);
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:#fff;border:1px solid #e2e8f0;border-radius:6px;">
          <span style="font-size:0.8rem;color:#1e293b;display:flex;align-items:center;gap:6px;min-width:0;flex:1;">
            <span style="color:#005930;flex-shrink:0;">${icon('checkCircle', 14)}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(name)}</span>
          </span>
          <button type="button" class="del-req-item-btn" data-idx="${idx}" style="background:none;border:none;cursor:pointer;color:#94a3b8;padding:2px;display:flex;" title="Remove document">
            ${icon('x', 14)}
          </button>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.del-req-item-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.idx, 10);
        items.splice(idx, 1);
        renderChecklist();
        renderChips();
      };
    });
  }

  function refreshTemplateDropdown() {
    const select = overlay.querySelector('#sup-req-template-select');
    if (!select) return;

    select.innerHTML = `
      <option value="">-- Custom Packet (No Template) --</option>
      ${savedTemplates.map(t => `
        <option value="${t.id}" ${String(selectedTemplateId) === String(t.id) ? 'selected' : ''}>
          ${escapeHtml(t.name)} &middot; (${Array.isArray(t.items) ? t.items.length : 0} documents)
        </option>
      `).join('')}
    `;

    const updateBtn = overlay.querySelector('#sup-tmpl-update-btn');
    const deleteBtn = overlay.querySelector('#sup-tmpl-delete-btn');
    if (updateBtn) updateBtn.style.display = selectedTemplateId ? 'inline-flex' : 'none';
    if (deleteBtn) deleteBtn.style.display = selectedTemplateId ? 'inline-flex' : 'none';
  }

  function bindEvents() {
    const closeModal = () => overlay.remove();
    overlay.querySelector('#sup-req-close').onclick = closeModal;
    overlay.querySelector('#sup-req-cancel').onclick = closeModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    const form = overlay.querySelector('#sup-req-form');
    const titleInput = overlay.querySelector('#sup-req-title');
    const notesInput = overlay.querySelector('#sup-req-notes');
    const dueInput = overlay.querySelector('#sup-req-due');
    const masterDriveInput = overlay.querySelector('#sup-req-master-drive');
    const newItemInput = overlay.querySelector('#sup-req-new-item');
    const addItemBtn = overlay.querySelector('#sup-req-add-item-btn');
    const errEl = overlay.querySelector('#sup-req-error');
    const submitBtn = overlay.querySelector('#sup-req-submit-btn');
    const searchInput = overlay.querySelector('#sup-req-search');
    const searchClearBtn = overlay.querySelector('#sup-req-search-clear');
    const clearAllBtn = overlay.querySelector('#sup-req-clear-all-btn');
    const skipVerifiedCheckbox = overlay.querySelector('#sup-req-skip-verified');
    const templateSelect = overlay.querySelector('#sup-req-template-select');
    const newTemplateToggleBtn = overlay.querySelector('#sup-tmpl-new-toggle-btn');
    const saveBox = overlay.querySelector('#sup-tmpl-save-box');
    const saveNameInput = overlay.querySelector('#sup-tmpl-name-input');
    const saveConfirmBtn = overlay.querySelector('#sup-tmpl-save-confirm');
    const saveCancelBtn = overlay.querySelector('#sup-tmpl-save-cancel');
    const updateTemplateBtn = overlay.querySelector('#sup-tmpl-update-btn');
    const deleteTemplateBtn = overlay.querySelector('#sup-tmpl-delete-btn');

    // Batch scope changes
    overlay.querySelectorAll('input[name="scope"]').forEach(radio => {
      radio.onchange = () => {
        currentScope = radio.value;
        renderModalShell();
      };
    });

    if (skipVerifiedCheckbox) {
      skipVerifiedCheckbox.onchange = () => {
        skipVerified = skipVerifiedCheckbox.checked;
      };
    }

    // Quick due date shortcuts
    overlay.querySelectorAll('.quick-due').forEach(b => {
      b.onclick = () => {
        const days = parseInt(b.dataset.days, 10);
        const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        dueInput.value = d;
        customDueDate = d;
      };
    });

    // Clear all checklist
    if (clearAllBtn) {
      clearAllBtn.onclick = () => {
        if (!items.length) return;
        items = [];
        renderChecklist();
        renderChips();
      };
    }

    // Search filter in choices bank
    if (searchInput) {
      searchInput.oninput = () => {
        catalogSearch = searchInput.value;
        if (searchClearBtn) searchClearBtn.style.display = catalogSearch ? 'flex' : 'none';
        renderChips();
      };
    }
    if (searchClearBtn) {
      searchClearBtn.onclick = () => {
        catalogSearch = '';
        searchInput.value = '';
        searchClearBtn.style.display = 'none';
        renderChips();
      };
    }

    // Add specific custom item
    const addCustomItem = () => {
      const v = newItemInput.value.trim();
      if (!v) return;
      const alreadyIn = items.some(it => getReqItemName(it).toLowerCase() === v.toLowerCase());
      if (alreadyIn) {
        errEl.textContent = `"${v}" is already included in this packet.`;
        errEl.style.display = 'block';
        return;
      }
      errEl.style.display = 'none';
      items.push(v);

      // Also dynamically register in catalog so it can be re-toggled
      if (!catalogAll.some(c => c.toLowerCase() === v.toLowerCase())) {
        catalogAll.push(v);
        let myCat = catalogCategories.find(c => c.key === 'custom');
        if (!myCat) {
          myCat = { category: 'My Custom Requirements', key: 'custom', items: [] };
          catalogCategories.push(myCat);
          renderCategories();
        }
        myCat.items.push(v);
      }

      newItemInput.value = '';
      renderChecklist();
      renderChips();
    };

    addItemBtn.onclick = addCustomItem;
    newItemInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomItem();
      }
    };

    // Template selection change
    if (templateSelect) {
      templateSelect.onchange = () => {
        const tId = templateSelect.value;
        selectedTemplateId = tId;
        refreshTemplateDropdown();

        const tmpl = savedTemplates.find(t => String(t.id) === String(tId));
        if (tmpl) {
          titleInput.value = tmpl.title || 'OJT Document Packet';
          notesInput.value = tmpl.instructions || '';
          if (tmpl.default_master_drive_url) {
            masterDriveInput.value = tmpl.default_master_drive_url;
          }
          items = Array.isArray(tmpl.items) ? tmpl.items.map(it => getReqItemName(it)).filter(Boolean) : [];
        }
        renderChecklist();
        renderChips();
      };
    }

    // Toggle save template dialog
    if (newTemplateToggleBtn) {
      newTemplateToggleBtn.onclick = () => {
        showSaveTemplateDialog = !showSaveTemplateDialog;
        saveBox.style.display = showSaveTemplateDialog ? 'flex' : 'none';
        if (showSaveTemplateDialog) {
          saveNameInput.value = titleInput.value ? `${titleInput.value} Template` : '';
          saveNameInput.focus();
        }
      };
    }
    if (saveCancelBtn) {
      saveCancelBtn.onclick = () => {
        showSaveTemplateDialog = false;
        saveBox.style.display = 'none';
      };
    }

    // Save as New Template confirm
    if (saveConfirmBtn) {
      saveConfirmBtn.onclick = async () => {
        const nameVal = saveNameInput.value.trim();
        if (!nameVal) {
          errEl.textContent = 'Please enter a name for your personalized template.';
          errEl.style.display = 'block';
          saveNameInput.focus();
          return;
        }
        if (!items.length) {
          errEl.textContent = 'Please add at least one requirement item before saving as a template.';
          errEl.style.display = 'block';
          return;
        }

        saveConfirmBtn.disabled = true;
        saveConfirmBtn.innerHTML = `${icon('loader', 12)} Saving...`;
        errEl.style.display = 'none';

        try {
          const res = await apiPost('/supervisor/requirement-templates', {
            name: nameVal,
            title: titleInput.value.trim() || 'OJT Document Packet',
            items: items,
            instructions: notesInput.value.trim() || null,
            default_master_drive_url: masterDriveInput.value.trim() || null,
          });

          if (res?.success && res.data) {
            savedTemplates.push(res.data);
            selectedTemplateId = String(res.data.id);
            showSaveTemplateDialog = false;
            saveBox.style.display = 'none';
            refreshTemplateDropdown();
            // Re-fetch catalog to harvest any new custom items
            apiGet('/supervisor/requirement-catalog').then(c => {
              if (c?.success) {
                catalogCategories = c.categories || [];
                catalogAll = c.all_items || [];
                renderCategories();
                renderChips();
              }
            });
          } else {
            errEl.textContent = res?.message || 'Failed to save template.';
            errEl.style.display = 'block';
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error saving template.';
          errEl.style.display = 'block';
        } finally {
          saveConfirmBtn.disabled = false;
          saveConfirmBtn.innerHTML = 'Save Template';
        }
      };
    }

    // Update active template
    if (updateTemplateBtn) {
      updateTemplateBtn.onclick = async () => {
        const curTmpl = savedTemplates.find(t => String(t.id) === String(selectedTemplateId));
        if (!curTmpl) return;
        if (!(await showConfirmDialog({
          title: 'Update Requirement Template',
          message: `Save current requirements into template "${curTmpl.name}"?`,
          confirmText: 'Update Template',
        }))) return;

        updateTemplateBtn.disabled = true;
        errEl.style.display = 'none';

        try {
          const res = await apiPut(`/supervisor/requirement-templates/${curTmpl.id}`, {
            title: titleInput.value.trim() || curTmpl.title,
            items: items,
            instructions: notesInput.value.trim() || null,
            default_master_drive_url: masterDriveInput.value.trim() || null,
          });

          if (res?.success && res.data) {
            curTmpl.title = res.data.title;
            curTmpl.items = res.data.items;
            curTmpl.instructions = res.data.instructions;
            curTmpl.default_master_drive_url = res.data.default_master_drive_url;
            refreshTemplateDropdown();
          } else {
            errEl.textContent = res?.message || 'Failed to update template.';
            errEl.style.display = 'block';
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error updating template.';
          errEl.style.display = 'block';
        } finally {
          updateTemplateBtn.disabled = false;
        }
      };
    }

    // Delete active template
    if (deleteTemplateBtn) {
      deleteTemplateBtn.onclick = async () => {
        const curTmpl = savedTemplates.find(t => String(t.id) === String(selectedTemplateId));
        if (!curTmpl) return;
        if (!(await showConfirmDialog({
          title: 'Delete Requirement Template',
          message: `Delete template "${curTmpl.name}"? This cannot be undone.`,
          confirmText: 'Delete Template',
          variant: 'danger',
        }))) return;

        deleteTemplateBtn.disabled = true;
        errEl.style.display = 'none';

        try {
          const res = await apiDelete(`/supervisor/requirement-templates/${curTmpl.id}`);
          if (res?.success) {
            savedTemplates = savedTemplates.filter(t => String(t.id) !== String(curTmpl.id));
            selectedTemplateId = '';
            refreshTemplateDropdown();
          } else {
            errEl.textContent = res?.message || 'Failed to delete template.';
            errEl.style.display = 'block';
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error deleting template.';
          errEl.style.display = 'block';
        } finally {
          deleteTemplateBtn.disabled = false;
        }
      };
    }

    // Submit packet assignment
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!items.length) {
        errEl.textContent = 'Please include at least one required checklist item.';
        errEl.style.display = 'block';
        return;
      }

      const masterDriveVal = masterDriveInput?.value.trim() || '';
      if (!masterDriveVal) {
        errEl.textContent = 'Please provide the Unified Section / Batch Google Drive Folder Link.';
        errEl.style.display = 'block';
        masterDriveInput?.focus();
        return;
      }

      const targets = resolveTargetStudents();
      const targetIds = targets.map(s => parseInt(s.id, 10)).filter(Boolean);

      if (!targetIds.length) {
        errEl.textContent = 'No eligible trainees selected to receive this packet.';
        errEl.style.display = 'block';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = `${icon('loader', 14)} Dispatching to ${targetIds.length} trainee${targetIds.length !== 1 ? 's' : ''}...`;
      errEl.style.display = 'none';

      try {
        const payload = {
          student_ids:      targetIds,
          interest_id:      interestId ? parseInt(interestId, 10) : null,
          posting_id:       postingId ? parseInt(postingId, 10) : null,
          title:            titleInput.value.trim() || 'Pre-Deployment OJT Document Packet',
          items:            items,
          due_date:         dueInput.value || null,
          instructions:     notesInput.value.trim() || null,
          master_drive_url: masterDriveVal,
          skip_verified:    skipVerifiedCheckbox ? skipVerifiedCheckbox.checked : true,
        };

        const res = await apiPost('/supervisor/requirements/assign', payload);

        if (res?.success) {
          closeModal();
          if (typeof onAssigned === 'function') {
            onAssigned(res);
          }
        } else {
          errEl.textContent = res?.message || 'Failed to assign requirements. Please try again.';
          errEl.style.display = 'block';
          submitBtn.disabled = false;
          submitBtn.innerHTML = `${icon('send', 13)} ${isBatchMode ? `Dispatch Packet to ${targetIds.length} Trainees` : 'Assign & Notify Student'}`;
        }
      } catch (err) {
        errEl.textContent = err.message || 'An unexpected error occurred.';
        errEl.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${icon('send', 13)} ${isBatchMode ? `Dispatch Packet to ${targetIds.length} Trainees` : 'Assign & Notify Student'}`;
      }
    };
  }

  // Initial render of modal shell
  renderModalShell();
  document.body.appendChild(overlay);

  // Fetch dynamic catalog and personalized templates asynchronously
  async function initCatalogAndTemplates() {
    try {
      const [catRes, tmplRes] = await Promise.all([
        apiGet('/supervisor/requirement-catalog').catch(() => null),
        apiGet('/supervisor/requirement-templates').catch(() => null),
      ]);

      if (catRes?.success) {
        catalogCategories = catRes.categories || [];
        catalogAll = catRes.all_items || [];
      }

      if (tmplRes?.success) {
        savedTemplates = tmplRes.data || [];
      }

      // Default selection if items is empty
      if (savedTemplates.length > 0 && items.length === 0) {
        const first = savedTemplates[0];
        selectedTemplateId = String(first.id);
        customTitle = first.title || customTitle;
        customNotes = first.instructions || customNotes;
        if (first.default_master_drive_url && !customMasterDrive) {
          customMasterDrive = first.default_master_drive_url;
        }
        items = Array.isArray(first.items) ? first.items.map(it => getReqItemName(it)).filter(Boolean) : [];
      } else if (items.length === 0 && catalogCategories.length > 0) {
        // Default to pre-deployment category items if no templates exist yet
        const preCat = catalogCategories.find(c => c.key === 'pre_deployment') || catalogCategories[0];
        if (preCat && Array.isArray(preCat.items)) {
          items = [...preCat.items];
        }
      }
    } catch (e) {
      console.error('Failed to load requirement catalog or templates:', e);
    } finally {
      isLoadingData = false;
      renderModalShell();
    }
  }

  initCatalogAndTemplates();
}

/**
 * Open modal to review submitted OJT requirements (Granular Item Review, Batch Approval & Changes).
 */
export function openReviewRequirementsModal({
  requirement,
  studentName = 'Student',
  requirementsDriveUrl = '',
  masterDriveUrl = '',
  onReviewed = null,
  onReassign = null,
}) {
  const existing = document.getElementById('sup-req-modal-overlay');
  if (existing) existing.remove();

  let activeReq = requirement;
  let items = Array.isArray(activeReq.items) ? [...activeReq.items] : [];

  const overlay = document.createElement('div');
  overlay.id = 'sup-req-modal-overlay';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center;
    z-index: 10000; padding: 16px;
  `;

  function renderModal() {
    const totalItems = items.length;
    const approvedCount = items.filter(it => it.status === 'approved').length;
    const revisionCount = items.filter(it => it.status === 'needs_revision').length;

    const currentStatus = activeReq.status || 'pending';
    let statusLabel = 'Under Review';
    let statusBg = '#dbeafe';
    let statusColor = '#1e40af';
    let statusBorder = '#93c5fd';

    if (currentStatus === 'verified' || (approvedCount === totalItems && totalItems > 0)) {
      statusLabel = 'Approved & Verified';
      statusBg = '#dcfce7';
      statusColor = '#15803d';
      statusBorder = '#86efac';
    } else if (currentStatus === 'needs_revision' || revisionCount > 0) {
      statusLabel = 'Revision Requested';
      statusBg = '#fee2e2';
      statusColor = '#b91c1c';
      statusBorder = '#fca5a5';
    } else if (currentStatus === 'pending') {
      statusLabel = 'Submission Pending';
      statusBg = '#fef3c7';
      statusColor = '#92400e';
      statusBorder = '#fcd34d';
    }

    const studentDriveUrl = activeReq.drive_url || requirementsDriveUrl || '';
    const unifiedDriveUrl = activeReq.master_drive_url || masterDriveUrl || '';

    overlay.innerHTML = `
      <div style="background:var(--bg-card, #fff);border:1px solid var(--border-default, #e2e8f0);border-radius:14px;max-width:650px;width:100%;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 24px 50px rgba(0,0,0,0.22);overflow:hidden;animation:sup-modal-in .18s ease-out;">
        
        <!-- Header -->
        <div style="padding:16px 20px;border-bottom:1px solid var(--border-default, #e2e8f0);display:flex;align-items:flex-start;justify-content:space-between;background:linear-gradient(135deg, rgba(0,89,48,0.06) 0%, rgba(2,132,199,0.05) 100%);">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:42px;height:42px;border-radius:10px;background:rgba(0,89,48,0.12);color:#005930;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${icon('clipboardCheck', 22)}
            </div>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <h3 style="margin:0;font-size:1.1rem;font-weight:700;color:var(--text-primary);">Review OJT Requirements</h3>
                  <span style="font-size:0.7rem;font-weight:700;padding:2px 8px;border-radius:99px;background:${statusBg};color:${statusColor};border:1px solid ${statusBorder};">
                    ${statusLabel}
                  </span>
                </div>
                <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-secondary);">
                  Trainee: <strong>${escapeHtml(studentName)}</strong> &middot; Packet: ${escapeHtml(activeReq.title || 'Pre-Deployment OJT')}
                </p>
              </div>
            </div>
            <button type="button" id="sup-rev-close" style="background:none;border:none;cursor:pointer;color:var(--text-secondary);padding:4px;" aria-label="Close">
              ${icon('x', 18)}
            </button>
          </div>

          <!-- Body Scroll -->
          <div style="padding:18px 20px;overflow-y:auto;display:flex;flex-direction:column;gap:14px;flex:1;">
            
            <!-- Dual Drive Links Row -->
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;">
              <!-- Master Unified Drive -->
              <div style="background:var(--bg-surface);border:1px solid var(--border-default);border-radius:10px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:0.68rem;font-weight:700;color:#0284c7;text-transform:uppercase;letter-spacing:0.04em;display:flex;align-items:center;gap:4px;">
                    ${icon('folder', 12)} Master Class Drive
                  </div>
                  ${unifiedDriveUrl ? `
                    <a href="${unifiedDriveUrl}" target="_blank" rel="noopener" style="font-size:0.78rem;color:var(--text-primary);font-weight:600;text-decoration:none;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${unifiedDriveUrl}">
                      ${unifiedDriveUrl}
                    </a>
                  ` : `<span style="font-size:0.75rem;color:var(--text-tertiary);">No master drive link configured</span>`}
                </div>
                ${unifiedDriveUrl ? `
                  <a href="${unifiedDriveUrl}" target="_blank" rel="noopener" class="btn btn--outline btn--sm" style="font-size:0.72rem;padding:4px 8px;gap:4px;white-space:nowrap;color:#0284c7;border-color:#bae6fd;">
                    ${icon('externalLink', 11)} Open
                  </a>
                ` : ''}
              </div>

              <!-- Student Subfolder -->
              <div style="background:rgba(0,89,48,0.06);border:1px solid rgba(0,89,48,0.22);border-radius:10px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:0.68rem;font-weight:700;color:var(--color-primary);text-transform:uppercase;letter-spacing:0.04em;display:flex;align-items:center;gap:4px;">
                    ${icon('folderOpen', 12)} Student Subfolder Link
                  </div>
                  ${studentDriveUrl ? `
                    <a href="${studentDriveUrl}" target="_blank" rel="noopener" style="font-size:0.78rem;color:var(--color-primary);font-weight:700;text-decoration:underline;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${studentDriveUrl}">
                      ${studentDriveUrl}
                    </a>
                  ` : `<span style="font-size:0.75rem;color:#D97706;">Folder link not submitted yet</span>`}
                </div>
                ${studentDriveUrl ? `
                  <a href="${studentDriveUrl}" target="_blank" rel="noopener" class="btn btn--sm" style="background:#005930;color:#fff;font-size:0.72rem;padding:4px 10px;gap:4px;white-space:nowrap;border:none;">
                    ${icon('externalLink', 11)} Open Folder
                  </a>
                ` : ''}
              </div>
            </div>

            <!-- Progress & Batch Action Bar -->
            <div style="background:var(--bg-surface);border:1px solid var(--border-default);border-radius:10px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div>
                <div style="font-size:0.84rem;font-weight:700;color:var(--text-primary);display:flex;align-items:center;gap:6px;">
                  <span>Verified Requirements:</span>
                  <span style="color:var(--color-primary);font-size:0.95rem;">${approvedCount}</span> / <span>${totalItems}</span>
                </div>
                <div style="font-size:0.74rem;color:var(--text-secondary);margin-top:2px;">
                  ${approvedCount === totalItems && totalItems > 0
                    ? 'All checklist items verified. Student is cleared to apply!'
                    : `${totalItems - approvedCount} item${totalItems - approvedCount !== 1 ? 's' : ''} still require approval before placement.`
                  }
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" id="sup-toggle-add-item-btn" class="btn btn--outline btn--sm" style="font-size:0.75rem;padding:5px 10px;gap:5px;">
                  ${icon('plus', 12)} Add Requirement
                </button>
                <button type="button" id="sup-batch-approve-btn" class="btn btn--primary btn--sm" style="background:#005930;border-color:#005930;color:#fff;font-size:0.75rem;padding:5px 12px;gap:5px;font-weight:700;">
                  ${icon('checkCircle', 13)} Batch Approve All
                </button>
              </div>
            </div>

            <!-- Dynamic Add Item Box (Hidden unless toggled) -->
            <div id="sup-add-item-box" style="display:none;flex-wrap:wrap;background:var(--bg-elevated);border:1px dashed var(--border-strong);border-radius:10px;padding:12px;gap:8px;align-items:center;">
              <input type="text" id="sup-new-item-name" class="form-input" placeholder="Document title (e.g. Drug Test Result, SSS E-1)..." style="flex:1;min-width:180px;padding:6px 10px;font-size:0.82rem;" />
              <button type="button" id="sup-confirm-add-item-btn" class="btn btn--primary btn--sm" style="font-size:0.75rem;padding:6px 12px;background:#005930;color:#fff;">
                Add Document
              </button>
              <button type="button" id="sup-cancel-add-item-btn" class="btn btn--ghost btn--sm" style="font-size:0.75rem;padding:6px 8px;">
                Cancel
              </button>
            </div>

            <!-- Checklist Items Granular List -->
            <div style="display:flex;flex-direction:column;gap:8px;">
              <div style="font-size:0.74rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.04em;">
                Document Checklist &amp; Granular Verification
              </div>

              ${items.map((it, idx) => {
                const itName = getReqItemName(it);
                const itStatus = it.status || 'pending';
                const itRemarks = it.remarks || '';
                const isApproved = itStatus === 'approved';
                const isRevision = itStatus === 'needs_revision';

                return `
                  <div class="sup-req-item-row" data-id="${escapeHtml(it.id)}" style="background:var(--bg-elevated);border:1px solid ${isApproved ? 'rgba(16,185,129,0.4)' : isRevision ? 'rgba(239,68,68,0.4)' : 'var(--border-default)'};border-radius:10px;padding:10px 14px;box-shadow:var(--shadow-xs);transition:all 0.15s ease;">
                    
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                      <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:180px;">
                        <span style="width:24px;height:24px;border-radius:6px;background:${isApproved ? 'rgba(16,185,129,0.12)' : isRevision ? 'rgba(239,68,68,0.12)' : 'rgba(0,89,48,0.08)'};color:${isApproved ? '#059669' : isRevision ? '#dc2626' : 'var(--color-primary)'};display:inline-flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:700;flex-shrink:0;">
                          ${isApproved ? icon('check', 13) : (idx + 1)}
                        </span>
                        <div>
                          <strong style="font-size:0.84rem;color:var(--text-primary);line-height:1.3;display:block;">${escapeHtml(itName)}</strong>
                          <span style="font-size:0.68rem;padding:1px 6px;border-radius:4px;background:${isApproved ? '#dcfce7;color:#15803d;border:1px solid #86efac;' : isRevision ? '#fee2e2;color:#b91c1c;border:1px solid #fca5a5;' : '#fef3c7;color:#92400e;border:1px solid #fcd34d;'};font-weight:700;display:inline-flex;align-items:center;gap:3px;margin-top:2px;">
                            ${isApproved ? `${icon('check', 10)} Approved` : isRevision ? `${icon('alertTriangle', 10)} Revision Needed` : `${icon('clock', 10)} Pending Review`}
                          </span>
                        </div>
                      </div>

                      <!-- Actions -->
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        ${!isApproved ? `
                          <button type="button" class="btn btn--sm btn-approve-single" data-id="${escapeHtml(it.id)}" style="background:#005930;color:#fff;border-color:#005930;font-size:0.74rem;padding:4px 10px;gap:4px;font-weight:600;" title="Approve this requirement">
                            ${icon('check', 12)} Approve
                          </button>
                        ` : `
                          <span style="font-size:0.75rem;color:#10B981;font-weight:700;display:inline-flex;align-items:center;gap:4px;padding:4px 8px;background:rgba(16,185,129,0.1);border-radius:6px;border:1px solid rgba(16,185,129,0.28);">
                            ${icon('checkCircle', 13)} Verified
                          </span>
                        `}

                        <button type="button" class="btn btn--outline btn--sm btn-toggle-revision" data-id="${escapeHtml(it.id)}" style="color:#EF4444;border-color:rgba(220,38,38,0.35);font-size:0.74rem;padding:4px 9px;gap:4px;" title="Request changes or add feedback">
                          ${icon('alertTriangle', 11)} ${isRevision ? 'Edit Feedback' : 'Request Changes'}
                        </button>

                        <button type="button" class="btn btn--ghost btn--xs btn-delete-item" data-id="${escapeHtml(it.id)}" data-name="${escapeHtml(itName)}" style="color:var(--text-tertiary);padding:4px 6px;" title="Remove this requirement">
                          ${icon('x', 14)}
                        </button>
                      </div>
                    </div>

                    <!-- Feedback Note if in revision -->
                    ${isRevision && itRemarks ? `
                      <div style="margin-top:8px;padding:8px 10px;background:rgba(239,68,68,0.08);border-left:3px solid #ef4444;border-radius:6px;font-size:0.76rem;color:#EF4444;line-height:1.45;">
                        <strong>Coordinator Note:</strong> "${escapeHtml(itRemarks)}"
                      </div>
                    ` : ''}

                    <!-- Inline Revision Drawer (Hidden by default) -->
                    <div class="revision-drawer" data-id="${escapeHtml(it.id)}" style="display:none;margin-top:8px;padding:8px 10px;background:var(--bg-surface);border:1px solid var(--border-default);border-radius:8px;">
                      <label style="display:block;font-size:0.72rem;font-weight:700;color:#EF4444;margin-bottom:4px;">
                        Feedback for Student (What needs to be corrected?):
                      </label>
                      <textarea class="revision-remarks-input form-textarea" rows="2" style="padding:6px 8px;font-size:0.78rem;min-height:60px;" placeholder="e.g. Incomplete notarization on page 2, missing signature...">${escapeHtml(itRemarks)}</textarea>
                      <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
                        <button type="button" class="btn btn--ghost btn--xs cancel-revision-btn" data-id="${escapeHtml(it.id)}" style="font-size:0.72rem;">Cancel</button>
                        <button type="button" class="btn btn--primary btn--xs submit-revision-btn" data-id="${escapeHtml(it.id)}" style="background:#dc2626;border-color:#dc2626;color:#fff;font-size:0.72rem;padding:4px 10px;">Send Feedback</button>
                      </div>
                    </div>

                  </div>
                `;
              }).join('')}
            </div>

            <p id="sup-rev-error" style="color:#dc2626;font-size:0.78rem;margin:0;display:none;"></p>
          </div>

          <!-- Footer -->
          <div style="padding:12px 20px;border-top:1px solid var(--border-default);display:flex;justify-content:space-between;align-items:center;background:var(--bg-surface);flex-wrap:wrap;gap:8px;">
            <div>
              ${typeof onReassign === 'function' ? `
                <button type="button" id="sup-rev-reassign-btn" class="btn btn--ghost btn--sm" style="color:var(--text-secondary);font-size:0.75rem;padding:5px 8px;">
                  ${icon('edit', 12)} Reassign Packet
                </button>
              ` : ''}
            </div>
            <button type="button" id="sup-rev-done-btn" class="btn btn--outline btn--sm" style="padding:6px 16px;">
              Done &amp; Close
            </button>
          </div>

      </div>
    `;

    bindModalEvents();
  }

  function bindModalEvents() {
    const closeModal = () => {
      overlay.remove();
      if (typeof onReviewed === 'function') onReviewed(activeReq);
    };

    overlay.querySelector('#sup-rev-close').onclick = closeModal;
    overlay.querySelector('#sup-rev-done-btn').onclick = closeModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    overlay.querySelector('#sup-rev-reassign-btn')?.addEventListener('click', () => {
      overlay.remove();
      if (typeof onReassign === 'function') onReassign();
    });

    const errEl = overlay.querySelector('#sup-rev-error');

    // Toggle Add Item box
    const toggleAddBtn = overlay.querySelector('#sup-toggle-add-item-btn');
    const addItemBox = overlay.querySelector('#sup-add-item-box');
    const newItemInput = overlay.querySelector('#sup-new-item-name');
    const confirmAddBtn = overlay.querySelector('#sup-confirm-add-item-btn');
    const cancelAddBtn = overlay.querySelector('#sup-cancel-add-item-btn');

    if (toggleAddBtn) {
      toggleAddBtn.onclick = () => {
        const isHidden = addItemBox.style.display === 'none';
        addItemBox.style.display = isHidden ? 'flex' : 'none';
        if (isHidden) newItemInput.focus();
      };
    }
    if (cancelAddBtn) {
      cancelAddBtn.onclick = () => {
        addItemBox.style.display = 'none';
        newItemInput.value = '';
      };
    }
    if (confirmAddBtn) {
      confirmAddBtn.onclick = async () => {
        const name = newItemInput.value.trim();
        if (!name) return;
        confirmAddBtn.disabled = true;
        try {
          const res = await apiPost(`/supervisor/requirements/${activeReq.id}/items`, { name });
          if (res?.success) {
            activeReq = res.data;
            items = Array.isArray(res.data.items) ? [...res.data.items] : [];
            renderModal();
            if (typeof onReviewed === 'function') onReviewed(activeReq);
          } else {
            errEl.textContent = res?.message || 'Failed to add item.';
            errEl.style.display = 'block';
            confirmAddBtn.disabled = false;
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error adding item.';
          errEl.style.display = 'block';
          confirmAddBtn.disabled = false;
        }
      };
    }

    // Batch Approve
    const batchBtn = overlay.querySelector('#sup-batch-approve-btn');
    if (batchBtn) {
      batchBtn.onclick = async () => {
        batchBtn.disabled = true;
        batchBtn.innerHTML = `${icon('loader', 13)} Approving...`;
        try {
          const res = await apiPut(`/supervisor/requirements/${activeReq.id}/batch-approve`);
          if (res?.success) {
            activeReq = res.data;
            items = Array.isArray(res.data.items) ? [...res.data.items] : [];
            renderModal();
            if (typeof onReviewed === 'function') onReviewed(activeReq);
          } else {
            errEl.textContent = res?.message || 'Failed to batch approve.';
            errEl.style.display = 'block';
            batchBtn.disabled = false;
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error occurred.';
          errEl.style.display = 'block';
          batchBtn.disabled = false;
        }
      };
    }

    // Approve Single Item
    overlay.querySelectorAll('.btn-approve-single').forEach(btn => {
      btn.onclick = async () => {
        const itemId = btn.dataset.id;
        btn.disabled = true;
        btn.innerHTML = `${icon('loader', 12)}...`;
        try {
          const res = await apiPut(`/supervisor/requirements/${activeReq.id}/item-review`, {
            item_id: itemId,
            action:  'approve',
          });
          if (res?.success) {
            activeReq = res.data;
            items = Array.isArray(res.data.items) ? [...res.data.items] : [];
            renderModal();
            if (typeof onReviewed === 'function') onReviewed(activeReq);
          } else {
            errEl.textContent = res?.message || 'Approval failed.';
            errEl.style.display = 'block';
            btn.disabled = false;
          }
        } catch (e) {
          errEl.textContent = e.message || 'Approval error.';
          errEl.style.display = 'block';
          btn.disabled = false;
        }
      };
    });

    // Toggle Revision Drawer
    overlay.querySelectorAll('.btn-toggle-revision').forEach(btn => {
      btn.onclick = () => {
        const itemId = btn.dataset.id;
        const drawer = overlay.querySelector(`.revision-drawer[data-id="${itemId}"]`);
        if (drawer) {
          const isHidden = drawer.style.display === 'none';
          drawer.style.display = isHidden ? 'block' : 'none';
          if (isHidden) {
            drawer.querySelector('textarea')?.focus();
          }
        }
      };
    });

    overlay.querySelectorAll('.cancel-revision-btn').forEach(btn => {
      btn.onclick = () => {
        const itemId = btn.dataset.id;
        const drawer = overlay.querySelector(`.revision-drawer[data-id="${itemId}"]`);
        if (drawer) drawer.style.display = 'none';
      };
    });

    // Submit Revision Feedback
    overlay.querySelectorAll('.submit-revision-btn').forEach(btn => {
      btn.onclick = async () => {
        const itemId = btn.dataset.id;
        const drawer = overlay.querySelector(`.revision-drawer[data-id="${itemId}"]`);
        const textarea = drawer?.querySelector('.revision-remarks-input');
        const remarks = textarea?.value.trim() || '';

        if (!remarks) {
          errEl.textContent = 'Please enter feedback on what the student needs to correct.';
          errEl.style.display = 'block';
          textarea?.focus();
          return;
        }

        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
          const res = await apiPut(`/supervisor/requirements/${activeReq.id}/item-review`, {
            item_id: itemId,
            action:  'request_changes',
            remarks: remarks,
          });
          if (res?.success) {
            activeReq = res.data;
            items = Array.isArray(res.data.items) ? [...res.data.items] : [];
            renderModal();
            if (typeof onReviewed === 'function') onReviewed(activeReq);
          } else {
            errEl.textContent = res?.message || 'Revision request failed.';
            errEl.style.display = 'block';
            btn.disabled = false;
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error occurred.';
          errEl.style.display = 'block';
          btn.disabled = false;
        }
      };
    });

    // Delete item
    overlay.querySelectorAll('.btn-delete-item').forEach(btn => {
      btn.onclick = async () => {
        const itemId = btn.dataset.id;
        const itemName = btn.dataset.name || 'this requirement';
        if (!(await showConfirmDialog({
          title: 'Remove Requirement',
          message: `Remove "${itemName}" from this student's requirements checklist?`,
          confirmText: 'Remove Item',
          variant: 'danger',
        }))) return;

        btn.disabled = true;
        try {
          const res = await apiDelete(`/supervisor/requirements/${activeReq.id}/items/${itemId}`);
          if (res?.success) {
            activeReq = res.data;
            items = Array.isArray(res.data.items) ? [...res.data.items] : [];
            renderModal();
            if (typeof onReviewed === 'function') onReviewed(activeReq);
          } else {
            errEl.textContent = res?.message || 'Failed to remove requirement.';
            errEl.style.display = 'block';
            btn.disabled = false;
          }
        } catch (e) {
          errEl.textContent = e.message || 'Error removing item.';
          errEl.style.display = 'block';
          btn.disabled = false;
        }
      };
    });
  }

  renderModal();
  document.body.appendChild(overlay);
}
