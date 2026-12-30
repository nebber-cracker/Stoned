/**
 * CHMSU HireMe — Coordinator (Supervisor) Portal
 * Promote Eligible Student(s) to Alumni / Graduate Modal
 * Uses the same dual-gate validation as the Admin portal.
 */
import { icon } from './icons.js';
import { apiRequest } from '../api/client.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDynamicSchoolYear() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return month >= 6 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

export function openPromoteGraduatesModal({ students = [], onPromoted } = {}) {
  const existing = document.getElementById('sup-promote-graduates-backdrop');
  if (existing) existing.remove();

  const eligible = students.filter(s => s && s.can_promote);
  const ineligible = students.filter(s => s && !s.can_promote);

  const candidateBatch = (eligible.length ? eligible : students)
    .map(s => s.batch)
    .find(b => b && String(b).trim() !== '');
  const defaultBatch = candidateBatch ? String(candidateBatch).trim() : getDynamicSchoolYear();

  const backdrop = document.createElement('div');
  backdrop.id = 'sup-promote-graduates-backdrop';
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '1100';

  backdrop.innerHTML = `
    <div class="modal" style="width:95vw;max-width:600px;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.28);">
      <div style="padding:18px 22px;border-bottom:1px solid var(--border-default,#e2e8f0);display:flex;align-items:center;justify-content:space-between;gap:12px;background:linear-gradient(135deg,rgba(0,89,48,0.08),rgba(16,185,129,0.05));">
        <div style="display:flex;align-items:center;gap:12px;min-width:0;">
          <div style="width:42px;height:42px;border-radius:12px;background:#005930;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${icon('graduationCap', 21)}
          </div>
          <div style="min-width:0;">
            <h3 style="margin:0;font-size:1.1rem;font-weight:800;color:var(--text-primary,#0f172a);">Promote to Alumni / Graduate</h3>
            <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-secondary,#475569);">
              ${eligible.length} eligible${ineligible.length ? ` · ${ineligible.length} ineligible (will be skipped)` : ''}
            </p>
          </div>
        </div>
        <button type="button" class="modal__close" id="spg-close" aria-label="Close">${icon('x', 16)}</button>
      </div>

      <div style="padding:20px 22px;max-height:68vh;overflow-y:auto;display:flex;flex-direction:column;gap:16px;">
        <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28);border-radius:10px;padding:12px 14px;font-size:0.82rem;color:#065f46;line-height:1.45;">
          <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:4px;">
            ${icon('award', 15)} Dual-Gate Requirements
          </div>
          Students must have completed <strong>600 OJT hours</strong> (including any accredited hours) and have at least <strong>1 submitted monthly evaluation</strong> with zero pending monthly evaluations. Promoting moves them to <strong>Graduate / Alumni</strong> and notifies Admin for visibility.
        </div>

        ${eligible.length ? `
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <label for="spg-batch-year" style="font-size:0.82rem;font-weight:700;color:var(--text-primary,#0f172a);">Graduation Batch / School Year</label>
              <span style="font-size:0.71rem;font-weight:600;color:#0369a1;background:rgba(2,132,199,0.1);padding:2px 8px;border-radius:99px;display:inline-flex;align-items:center;gap:4px;">
                ${icon('calendar', 11)} Auto-detected
              </span>
            </div>
            <input type="text" id="spg-batch-year" value="${escapeHtml(defaultBatch)}" placeholder="e.g. ${escapeHtml(defaultBatch)}" style="width:100%;padding:9px 12px;border:1px solid var(--border-default,#cbd5e1);border-radius:8px;font-size:0.88rem;" />
            <div style="font-size:0.74rem;color:var(--text-secondary,#64748b);margin-top:4px;display:flex;align-items:center;gap:4px;">
              ${icon('info', 11)} S.Y. ${escapeHtml(defaultBatch)} — edit if needed.
            </div>
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:0.82rem;font-weight:700;color:var(--text-primary,#0f172a);">Ready to Promote</span>
              <span style="font-size:0.72rem;font-weight:700;color:#047857;background:rgba(16,185,129,0.12);padding:2px 8px;border-radius:99px;">${eligible.length} Total</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:200px;overflow-y:auto;">
              ${eligible.map(st => `
                <div style="border:1px solid var(--border-default,#e2e8f0);border-radius:10px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--bg-card,#fff);">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:0.88rem;color:var(--text-primary,#0f172a);">${escapeHtml(st.name)}</div>
                    <div style="font-size:0.75rem;color:var(--text-secondary,#64748b);">
                      ${escapeHtml(st.course || '—')}${st.section && st.section !== '—' ? ' · Sec ' + escapeHtml(st.section) : ''} · ID: ${escapeHtml(st.studentId || '—')}
                      ${st.submitted_eval_count != null ? ` · ${st.submitted_eval_count} monthly eval${st.submitted_eval_count === 1 ? '' : 's'}${st.latest_eval_label ? ` (Last: ${escapeHtml(st.latest_eval_label)})` : ''}` : ''}
                    </div>
                    ${st.submitted_eval_count === 1 ? `<div style="font-size:0.71rem;color:#b45309;margin-top:2px;">Only 1 monthly evaluation on record — verify no final month is missing before promoting.</div>` : ''}
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    <span style="font-size:0.72rem;font-weight:700;color:#0369a1;background:rgba(2,132,199,0.1);padding:3px 8px;border-radius:99px;display:inline-flex;align-items:center;gap:4px;">
                      ${icon('checkCircle', 11)} ${Number(st.totalCurriculumHours ?? st.completedHours ?? 0)}h / ${st.requiredHours ?? st.required_hours ?? 600}h
                    </span>
                    <span style="font-size:0.72rem;font-weight:700;color:#047857;background:rgba(16,185,129,0.12);padding:3px 8px;border-radius:99px;display:inline-flex;align-items:center;gap:4px;">
                      ${st.evaluation_score != null
                        ? `<span style="color:#f59e0b;display:inline-flex;">${icon('starFilled', 11)}</span> ${Number(st.evaluation_score).toFixed(1)} Eval`
                        : `${icon('checkCircle', 11)} Qualitative`}
                    </span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : `
          <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:14px;color:#991b1b;font-size:0.84rem;font-weight:600;">
            None of the selected students currently meet both graduation requirements (required OJT hours + submitted monthly evaluation with no pending monthly evaluations).
          </div>
        `}

        ${ineligible.length ? `
          <div>
            <div style="font-size:0.78rem;font-weight:700;color:#b45309;margin-bottom:6px;">Not Yet Eligible (Will Be Skipped — ${ineligible.length})</div>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:140px;overflow-y:auto;">
              ${ineligible.map(st => `
                <div style="border:1px solid #fde68a;background:#fffbeb;border-radius:8px;padding:8px 10px;font-size:0.76rem;color:#92400e;">
                  <strong>${escapeHtml(st.name)}</strong>: ${escapeHtml(st.ineligible_reason || 'Does not meet dual-gate graduation requirements.')}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <p id="spg-error" style="margin:0;color:#dc2626;font-size:0.82rem;font-weight:600;display:none;"></p>
      </div>

      <div style="padding:14px 22px;border-top:1px solid var(--border-default,#e2e8f0);background:var(--bg-secondary,#f8fafc);display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn--outline btn--sm" id="spg-cancel">Cancel</button>
        <button type="button" class="btn btn--primary btn--sm" id="spg-confirm" style="background:#005930;border-color:#005930;color:#fff;gap:6px;${!eligible.length ? 'opacity:0.5;cursor:not-allowed;' : ''}" ${!eligible.length ? 'disabled' : ''}>
          ${icon('graduationCap', 14)} Confirm &amp; Promote${eligible.length ? ` (${eligible.length})` : ''}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.querySelector('#spg-close')?.addEventListener('click', close);
  backdrop.querySelector('#spg-cancel')?.addEventListener('click', close);
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) close();
  });

  const confirmBtn = backdrop.querySelector('#spg-confirm');
  const errEl = backdrop.querySelector('#spg-error');
  confirmBtn?.addEventListener('click', async () => {
    if (!eligible.length) return;
    const batch = backdrop.querySelector('#spg-batch-year')?.value.trim() || defaultBatch;
    errEl.style.display = 'none';
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = `${icon('graduationCap', 14)} Promoting...`;

    try {
      const res = await apiRequest(
        'POST',
        '/supervisor/students/promote-graduates',
        {
          student_ids: eligible.map(s => s.id),
          batch,
        },
        { returnErrorBody: true }
      );

      if (res && res.success) {
        close();
        if (typeof onPromoted === 'function') onPromoted(res);
      } else {
        errEl.textContent = res?.message || 'Unable to promote selected student(s).';
        errEl.style.display = 'block';
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = `${icon('graduationCap', 14)} Confirm &amp; Promote (${eligible.length})`;
      }
    } catch (err) {
      errEl.textContent = err?.message || 'Network error while promoting student(s).';
      errEl.style.display = 'block';
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = `${icon('graduationCap', 14)} Confirm &amp; Promote (${eligible.length})`;
    }
  });
}
