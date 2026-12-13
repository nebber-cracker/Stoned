/**
 * CHMSU HireMe — Graduate PEO Tracer & Self-Assessment Component
 */
import { icon } from './icons.js';
import { apiGet, apiPost, apiCache } from '../api/client.js';
import { showToast } from '../utils.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderPeoCardsHtml(peos = []) {
  if (!peos.length) {
    return `<div style="color:var(--text-secondary);font-size:0.85rem;">No PEO objectives configured for your program yet.</div>`;
  }

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-4);">
      ${peos.map(p => {
        const score = Number(p.score ?? 0);
        const pctVal = Math.round((score / 5.0) * 100);
        const isMet = score >= 3.5;
        const color = isMet ? '#005930' : '#D97706';
        const sourceBadge = p.is_explicit
          ? `<span class="badge badge--success" style="font-size:0.65rem;">Self-Assessed</span>`
          : `<span class="badge badge--neutral" style="font-size:0.65rem;">Profile Heuristic</span>`;

        return `
          <div style="background:var(--bg-secondary);padding:var(--space-4);border-radius:var(--radius-lg);border:1px solid var(--border-default);display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <span style="font-size:0.74rem;font-weight:700;color:var(--color-primary);">${escapeHtml(p.code)}</span>
                ${sourceBadge}
              </div>
              <div style="font-size:0.88rem;font-weight:700;color:var(--text-primary);margin-bottom:4px;">${escapeHtml(p.title)}</div>
              <p style="font-size:0.75rem;color:var(--text-secondary);line-height:1.45;margin:0 0 8px;">${escapeHtml(p.evidence || 'Evaluated from your career & skills profile')}</p>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:0.74rem;font-weight:600;margin-bottom:4px;">
                <span style="color:${color};">${pctVal}% Attained</span>
                <span style="color:var(--text-secondary);">${score.toFixed(1)} / 5.0</span>
              </div>
              <div style="width:100%;height:6px;background:var(--border-default);border-radius:99px;overflow:hidden;">
                <div style="width:${Math.min(100, pctVal)}%;height:100%;background:${color};border-radius:99px;"></div>
              </div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

export function renderPeoSectionSkeleton() {
  const cached = apiCache.get('/jobseeker/peo-survey')?.data;
  const bodyHtml = cached?.success && Array.isArray(cached.peos)
    ? renderPeoCardsHtml(cached.peos)
    : `<div style="display:flex;align-items:center;gap:10px;color:var(--text-secondary);font-size:0.85rem;">
         ${icon('loader', 18)} Loading your curriculum outcomes telemetry...
       </div>`;

  return `
    <section class="page-section" id="peo-tracer-section">
      <div class="section-header">
        <div>
          <h2 class="section-title">${icon('award', 22)} Program Educational Objectives (PEO) Tracer</h2>
          <p class="section-subtitle">Self-assess how your degree prepared you for your career outcomes</p>
        </div>
        <button class="btn btn--primary btn--sm" id="btn-open-peo-survey" type="button">
          ${icon('edit', 14)} Update PEO Survey
        </button>
      </div>
      <div class="card" id="peo-tracer-card" style="padding:var(--space-5);background:var(--bg-elevated);border:1px solid var(--border-default);border-radius:var(--radius-xl);">
        ${bodyHtml}
      </div>
    </section>`;
}

export async function hydratePeoSection(container) {
  const section = container.querySelector('#peo-tracer-section');
  const card = container.querySelector('#peo-tracer-card');
  if (!section || !card) return;

  try {
    const res = await apiGet('/jobseeker/peo-survey');
    if (!res?.success || !Array.isArray(res.peos)) return;

    card.innerHTML = renderPeoCardsHtml(res.peos);

    const btn = container.querySelector('#btn-open-peo-survey');
    if (btn) {
      btn.onclick = () => openPeoSurveyModal(res.peos, async () => {
        const fresh = await apiGet('/jobseeker/peo-survey', { forceRefresh: true });
        if (fresh?.success && Array.isArray(fresh.peos)) {
          card.innerHTML = renderPeoCardsHtml(fresh.peos);
          res.peos = fresh.peos;
        }
      });
    }
  } catch {
    card.innerHTML = `<div style="color:var(--text-secondary);font-size:0.85rem;">Unable to load PEO tracer telemetry right now.</div>`;
  }
}

export function openPeoSurveyModal(peos, onSaved) {
  document.getElementById('peo-survey-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'peo-survey-modal';
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;';

  const fields = peos.map(p => {
    const s = Number(p.score ?? 3);
    return `
      <div style="background:var(--bg-secondary);padding:var(--space-4);border-radius:var(--radius-lg);margin-bottom:var(--space-3);border:1px solid var(--border-default);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">
          <span style="font-weight:700;font-size:0.85rem;color:var(--color-primary);">${escapeHtml(p.code)}: ${escapeHtml(p.title)}</span>
          <select class="form-select peo-score-input" data-peo-id="${p.peo_id}" style="width:auto;max-width:100%;padding:5px 28px 5px 10px;font-size:0.78rem;">
            <option value="5" ${s >= 4.5 ? 'selected' : ''}>5 - Highly Proficient (Mastery)</option>
            <option value="4" ${s >= 3.5 && s < 4.5 ? 'selected' : ''}>4 - Proficient (Strong)</option>
            <option value="3" ${s >= 2.5 && s < 3.5 ? 'selected' : ''}>3 - Developing (Satisfactory)</option>
            <option value="2" ${s >= 1.5 && s < 2.5 ? 'selected' : ''}>2 - Emerging (Basic)</option>
            <option value="1" ${s < 1.5 ? 'selected' : ''}>1 - Novice (Initial)</option>
          </select>
        </div>
        <p style="font-size:0.75rem;color:var(--text-secondary);margin:0 0 8px;line-height:1.45;">${escapeHtml(p.description)}</p>
        <input type="text" class="form-input peo-evidence-input" data-peo-id="${p.peo_id}"
          placeholder="Brief evidence (e.g., current role, employer, certification, project)"
          value="${escapeHtml(p.evidence || '')}"
          style="width:100%;font-size:0.78rem;padding:7px 10px;" />
      </div>`;
  }).join('');

  overlay.innerHTML = `
    <div style="background:var(--bg-elevated);border-radius:var(--radius-xl);max-width:640px;width:100%;max-height:90vh;display:flex;flex-direction:column;box-shadow:var(--shadow-xl);overflow:hidden;border:1px solid var(--border-default);">
      <div style="padding:var(--space-5);border-bottom:1px solid var(--border-default);display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <h3 style="font-size:1rem;font-weight:700;margin:0;">Graduate Career &amp; PEO Tracer Survey</h3>
          <p style="font-size:0.78rem;color:var(--text-secondary);margin:4px 0 0;">Rate your university training alignment and post-graduation career outcomes</p>
        </div>
        <button type="button" id="peo-modal-close" aria-label="Close" style="background:none;border:none;cursor:pointer;color:var(--text-tertiary);flex-shrink:0;">${icon('x', 20)}</button>
      </div>
      <div style="padding:var(--space-5);overflow-y:auto;flex:1;">
        ${fields}
      </div>
      <div style="padding:var(--space-4) var(--space-5);border-top:1px solid var(--border-default);display:flex;justify-content:flex-end;gap:10px;background:var(--bg-primary);">
        <button type="button" class="btn btn--secondary btn--sm" id="peo-modal-cancel">Cancel</button>
        <button type="button" class="btn btn--primary btn--sm" id="peo-modal-submit">${icon('check', 14)} Submit Self-Assessment</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#peo-modal-close')?.addEventListener('click', close);
  overlay.querySelector('#peo-modal-cancel')?.addEventListener('click', close);

  overlay.querySelector('#peo-modal-submit')?.addEventListener('click', async () => {
    const submitBtn = overlay.querySelector('#peo-modal-submit');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    const responses = [];
    overlay.querySelectorAll('.peo-score-input').forEach(sel => {
      const peoId = parseInt(sel.dataset.peoId, 10);
      const evInput = overlay.querySelector(`.peo-evidence-input[data-peo-id="${peoId}"]`);
      responses.push({
        peo_id: peoId,
        score: parseFloat(sel.value),
        evidence: evInput ? evInput.value.trim() : null,
      });
    });

    try {
      const res = await apiPost('/jobseeker/peo-survey', { responses });
      if (res?.success) {
        showToast('PEO tracer assessment saved!', 'success');
        close();
        if (typeof onSaved === 'function') await onSaved();
      } else {
        showToast(res?.message || 'Failed to save PEO assessment.', 'error');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${icon('check', 14)} Submit Self-Assessment`;
      }
    } catch {
      showToast('Error communicating with the server.', 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${icon('check', 14)} Submit Self-Assessment`;
    }
  });
}
