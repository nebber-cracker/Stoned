/* ── Coordinator Program/Campus OJT Required Hours Modal ── */
import { icon } from './icons.js';
import { apiGet, apiPost, apiPut, apiDelete } from '../api/client.js';
import { showToast } from './ui-feedback.js';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function openOjtHoursSettingsModal({ onUpdated } = {}) {
  document.getElementById('sup-ojt-hours-backdrop')?.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'sup-ojt-hours-backdrop';
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.style.cssText = 'z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;';
  backdrop.innerHTML = `
    <div class="modal modal--visible" style="max-width:560px;width:100%;border-radius:16px;overflow:hidden;">
      <div class="modal__header" style="padding:18px 22px;border-bottom:1px solid var(--border-default);display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:36px;height:36px;border-radius:10px;background:var(--color-primary-bg,#e6f4ed);color:var(--color-primary,#005930);display:inline-flex;align-items:center;justify-content:center;">${icon('clock', 18)}</span>
          <div>
            <h3 style="margin:0;font-size:1.05rem;font-weight:800;">Required OJT Hours</h3>
            <p style="margin:2px 0 0;font-size:0.78rem;color:var(--text-secondary);">Scoped strictly to your assigned program &amp; campus</p>
          </div>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" id="ohs-close">${icon('x', 16)}</button>
      </div>
      <div class="modal__body" id="ohs-body" style="padding:20px 22px;max-height:70vh;overflow-y:auto;">
        <div style="text-align:center;padding:28px;color:var(--text-secondary);font-size:0.88rem;">Loading current OJT hour configuration…</div>
      </div>
      <div class="modal__footer" id="ohs-footer" style="padding:14px 22px;border-top:1px solid var(--border-default);display:flex;justify-content:flex-end;gap:8px;background:var(--bg-secondary);">
        <button type="button" class="btn btn--outline btn--sm" id="ohs-cancel">Close</button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);
  const close = () => backdrop.remove();
  backdrop.querySelector('#ohs-close').addEventListener('click', close);
  backdrop.querySelector('#ohs-cancel').addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const body = backdrop.querySelector('#ohs-body');
  const footer = backdrop.querySelector('#ohs-footer');

  let state;
  try {
    const res = await apiGet('/supervisor/ojt-hour-settings');
    if (!res?.success || !res?.data) throw new Error(res?.message || 'Unable to load settings.');
    state = res.data;
  } catch (err) {
    body.innerHTML = `<div style="padding:16px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:0.86rem;">${esc(err?.message || 'Failed to load OJT hour settings.')}</div>`;
    return;
  }

  const eff = state.effective;
  const glob = state.global;

  function renderForm(errorMsg = '') {
    const srcBadge = state.has_override
      ? `<span class="badge badge--warning" style="font-size:0.72rem;">Custom Override</span>`
      : `<span class="badge badge--neutral" style="font-size:0.72rem;">Inherited from Global Default</span>`;

    body.innerHTML = `
      <div style="background:var(--bg-secondary);border:1px solid var(--border-default);border-radius:12px;padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
          <strong style="font-size:0.88rem;color:var(--text-primary);">${esc(state.course)}</strong>
          ${srcBadge}
        </div>
        <div style="font-size:0.78rem;color:var(--text-secondary);">
          Campus: <strong>${esc(state.campus)}</strong> &middot;
          Current: <strong>${eff.total_required_hours}h</strong> (${eff.company_required_hours}h company + ${eff.supervisor_required_hours}h coordinator)
          ${state.has_override ? `<br>Global Default: ${glob.total_required_hours}h (${glob.company_required_hours}h + ${glob.supervisor_required_hours}h)` : ''}
        </div>
        ${eff.change_reason ? `<div style="font-size:0.74rem;color:var(--text-tertiary);margin-top:4px;">Last note: ${esc(eff.change_reason)}${eff.updated_by ? ` (${esc(eff.updated_by)})` : ''}</div>` : ''}
      </div>

      ${errorMsg ? `<div id="ohs-error" style="padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:0.82rem;margin-bottom:12px;">${esc(errorMsg)}</div>` : '<div id="ohs-error" style="display:none;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:0.82rem;margin-bottom:12px;"></div>'}

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:14px;">
        <div class="form-group">
          <label class="form-label" style="font-size:0.78rem;">Company DTR Hours</label>
          <input type="number" id="ohs-comp" class="form-input" min="1" max="2000" value="${eff.company_required_hours}" />
        </div>
        <div class="form-group">
          <label class="form-label" style="font-size:0.78rem;">Coordinator Hours</label>
          <input type="number" id="ohs-sup" class="form-input" min="0" max="1000" value="${eff.supervisor_required_hours}" />
        </div>
        <div class="form-group">
          <label class="form-label" style="font-size:0.78rem;">Total Required</label>
          <input type="text" id="ohs-total" class="form-input" value="${eff.total_required_hours} hrs" readonly style="font-weight:800;background:var(--bg-secondary);color:var(--color-primary,#005930);" />
        </div>
      </div>

      <div class="form-group" style="margin-bottom:12px;">
        <label class="form-label" style="font-size:0.78rem;">Reason for Change <span style="color:#dc2626;">*</span></label>
        <textarea id="ohs-reason" class="form-input" rows="2" placeholder="e.g., Updated per revised CMO / college memo for this campus" style="resize:vertical;"></textarea>
      </div>

      <label style="display:flex;align-items:flex-start;gap:8px;font-size:0.82rem;color:var(--text-primary);cursor:pointer;padding:10px 12px;border:1px solid var(--border-default);border-radius:10px;background:var(--bg-secondary);">
        <input type="checkbox" id="ohs-apply-existing" checked style="margin-top:2px;" />
        <span>
          <strong>Apply to all current active &amp; future trainees</strong> in this program and campus.<br>
          <span style="font-size:0.75rem;color:var(--text-secondary);">Already-graduated alumni and past pull-out/emergency snapshots are never modified. Logged hours are never deleted.</span>
        </span>
      </label>
    `;

    footer.innerHTML = `
      ${state.has_override ? `<button type="button" class="btn btn--outline btn--sm" id="ohs-reset" style="margin-right:auto;color:#dc2626;border-color:#fca5a5;">Reset to Global (${glob.total_required_hours}h)</button>` : ''}
      <button type="button" class="btn btn--outline btn--sm" id="ohs-cancel-2">Cancel</button>
      <button type="button" class="btn btn--primary btn--sm" id="ohs-preview-btn">${icon('eye', 14)} Preview &amp; Save</button>
    `;

    const compInput = body.querySelector('#ohs-comp');
    const supInput = body.querySelector('#ohs-sup');
    const totalInput = body.querySelector('#ohs-total');
    const syncTotal = () => {
      const sum = Math.max(0, (parseInt(compInput.value, 10) || 0) + (parseInt(supInput.value, 10) || 0));
      totalInput.value = `${sum} hrs`;
    };
    compInput.addEventListener('input', syncTotal);
    supInput.addEventListener('input', syncTotal);

    footer.querySelector('#ohs-cancel-2').addEventListener('click', close);
    footer.querySelector('#ohs-reset')?.addEventListener('click', async () => {
      if (!confirm(`Remove the custom override for ${state.course} (${state.campus})? Active non-alumni trainees in your scope will revert to the inherited program-wide override or global default (${glob.total_required_hours}h).`)) return;
      try {
        const res = await apiDelete('/supervisor/ojt-hour-settings');
        if (!res?.success) {
          showToast(res?.message || 'Unable to reset override.', 'error');
          return;
        }
        showToast(res.message || 'Reset to global default.', 'success');
        close();
        if (typeof onUpdated === 'function') onUpdated(res.data?.inherited);
      } catch (err) {
        showToast(err?.message || 'Error resetting override.', 'error');
      }
    });

    footer.querySelector('#ohs-preview-btn').addEventListener('click', async () => {
      const companyHours = parseInt(compInput.value, 10);
      const supervisorHours = parseInt(supInput.value, 10);
      const reason = body.querySelector('#ohs-reason').value.trim();
      const applyToExisting = body.querySelector('#ohs-apply-existing').checked;
      const errBox = body.querySelector('#ohs-error');

      if (!companyHours || companyHours < 1) {
        errBox.textContent = 'Company DTR hours must be at least 1.';
        errBox.style.display = 'block';
        return;
      }
      if (isNaN(supervisorHours) || supervisorHours < 0) {
        errBox.textContent = 'Coordinator hours must be 0 or more.';
        errBox.style.display = 'block';
        return;
      }
      if (companyHours + supervisorHours > 2000) {
        errBox.textContent = 'Total required hours cannot exceed 2,000.';
        errBox.style.display = 'block';
        return;
      }
      if (reason.length < 5) {
        errBox.textContent = 'Please provide a brief reason (at least 5 characters).';
        errBox.style.display = 'block';
        return;
      }

      errBox.style.display = 'none';
      const btn = footer.querySelector('#ohs-preview-btn');
      btn.disabled = true;
      btn.textContent = 'Checking impact…';

      try {
        const prev = await apiPost('/supervisor/ojt-hour-settings/preview', {
          company_required_hours: companyHours,
          supervisor_required_hours: supervisorHours,
          apply_to_existing: applyToExisting,
        });
        if (!prev?.success) throw new Error(prev?.message || 'Preview failed.');
        renderPreview(prev.data, { companyHours, supervisorHours, reason, applyToExisting });
      } catch (err) {
        btn.disabled = false;
        btn.innerHTML = `${icon('eye', 14)} Preview &amp; Save`;
        errBox.textContent = err?.message || 'Could not preview impact.';
        errBox.style.display = 'block';
      }
    });
  }

  function renderPreview(p, draft) {
    const conflictsHtml = p.conflicting_postings_count > 0
      ? `<div style="padding:10px 12px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;color:#92400e;font-size:0.8rem;margin-top:12px;">
          <strong>Warning:</strong> ${p.conflicting_postings_count} open OJT posting(s) currently list fewer hours than ${p.total_required_hours}h. Students may be blocked from applying until companies update those postings.
          <ul style="margin:6px 0 0 18px;padding:0;">
            ${p.conflicting_postings.map(c => `<li>${esc(c.title)} (${esc(c.company_name)}) — ${esc(c.duration)}</li>`).join('')}
          </ul>
        </div>`
      : '';

    body.innerHTML = `
      <h4 style="margin:0 0 10px;font-size:0.96rem;font-weight:800;">Confirm Required Hours Change</h4>
      <div style="background:var(--bg-secondary);border:1px solid var(--border-default);border-radius:12px;padding:14px;font-size:0.86rem;line-height:1.6;">
        <div><strong>Scope:</strong> ${esc(state.course)} &middot; ${esc(state.campus)}</div>
        <div><strong>New Target:</strong> ${p.total_required_hours}h (${p.company_required_hours}h company + ${p.supervisor_required_hours}h coordinator)</div>
        <div><strong>Reason:</strong> ${esc(draft.reason)}</div>
        <hr style="border:none;border-top:1px solid var(--border-default);margin:10px 0;" />
        <div><strong>Active trainees updated now:</strong> ${p.affected_active_records}</div>
        <div><strong>Newly eligible for graduation/promotion:</strong> ${p.newly_eligible_count} <span style="font-size:0.75rem;color:var(--text-secondary);">(status stays active)</span></div>
        <div><strong>Already over new cap:</strong> ${p.over_cap_count} <span style="font-size:0.75rem;color:var(--text-secondary);">(logged hours kept, capped at 100%)</span></div>
        <div><strong>Already-graduated alumni untouched:</strong> ${p.excluded_alumni_count}</div>
      </div>
      ${conflictsHtml}
    `;

    footer.innerHTML = `
      <button type="button" class="btn btn--outline btn--sm" id="ohs-back">Back</button>
      <button type="button" class="btn btn--primary btn--sm" id="ohs-confirm-save">${icon('checkCircle', 14)} Confirm &amp; Apply</button>
    `;

    footer.querySelector('#ohs-back').addEventListener('click', () => renderForm());
    footer.querySelector('#ohs-confirm-save').addEventListener('click', async () => {
      const btn = footer.querySelector('#ohs-confirm-save');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        const res = await apiPut('/supervisor/ojt-hour-settings', {
          company_required_hours: draft.companyHours,
          supervisor_required_hours: draft.supervisorHours,
          apply_to_existing: draft.applyToExisting,
          change_reason: draft.reason,
        });
        if (!res?.success) throw new Error(res?.message || 'Unable to save.');
        showToast(res.message || 'OJT hours updated!', 'success');
        close();
        if (typeof onUpdated === 'function') onUpdated(res.data?.setting);
      } catch (err) {
        renderForm(err?.message || 'Failed to save OJT hours.');
      }
    });
  }

  renderForm();
}
