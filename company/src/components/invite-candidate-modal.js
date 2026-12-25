/**
 * CHMSU HireMe — Company Portal Candidate Picker & Invite Modal
 * Lets a company search, filter, inspect, and invite a student (OJT posting)
 * or student/graduate/jobseeker (Job listing) directly to a specific posting.
 */
import { icon } from './icons.js';
import { apiGet, apiPost, directStorageUrl } from '../api/client.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast--${type} toast--visible`;
  toast.innerHTML = `${icon(type === 'success' ? 'checkCircle' : 'alertCircle', 16)} <span>${escapeHtml(message)}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.remove('toast--visible');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function getMatchBadge(score, rec) {
  const num = Math.round(Number(score) || 0);
  const tier = rec?.tier || (num >= 71 ? 'highly_recommended' : (num > 25 ? 'recommended' : 'not_recommended'));
  if (tier === 'highly_recommended') {
    return `<span style="background:rgba(16,185,129,0.12);color:#047857;border:1px solid rgba(16,185,129,0.28);font-size:0.7rem;font-weight:700;padding:2px 8px;border-radius:99px;">${num}% Match &middot; Highly Recommended</span>`;
  }
  if (tier === 'recommended') {
    return `<span style="background:rgba(59,130,246,0.1);color:#1d4ed8;border:1px solid rgba(59,130,246,0.25);font-size:0.7rem;font-weight:700;padding:2px 8px;border-radius:99px;">${num}% Match &middot; Recommended</span>`;
  }
  return `<span style="background:#f1f5f9;color:#475569;border:1px solid #e2e8f0;font-size:0.7rem;font-weight:700;padding:2px 8px;border-radius:99px;">${num}% Match</span>`;
}

function getRequirementPill(c) {
  if (c.requirements_verified) {
    return `<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(16,185,129,0.12);color:#047857;border:1px solid rgba(16,185,129,0.28);font-size:0.69rem;font-weight:700;padding:2px 8px;border-radius:99px;">${icon('shield', 11)} Docs Verified</span>`;
  }
  const st = c.requirement_status || 'unassigned';
  const labelMap = {
    submitted: 'Docs Pending Review',
    needs_revision: 'Docs Need Revision',
    pending: 'Docs Not Submitted',
    unassigned: 'Docs Unassigned',
  };
  return `<span style="display:inline-flex;align-items:center;gap:4px;background:#fffbeb;color:#b45309;border:1px solid #fde68a;font-size:0.69rem;font-weight:700;padding:2px 8px;border-radius:99px;" title="Student can be invited now, but must complete & verify requirements before accepting.">${icon('alertCircle', 11)} ${labelMap[st] || 'Docs Pending'}</span>`;
}

/**
 * Open the candidate picker modal for an OJT posting or Job listing.
 * @param {{ context: 'ojt'|'job', posting: Object, onInvited?: Function }} options
 */
export function openInviteCandidateModal({ context = 'ojt', posting, onInvited } = {}) {
  if (!posting?.id) return;
  const isOjt = context === 'ojt';
  const title = posting.slotTitle || posting.title || 'Opportunity';
  const subtitle = isOjt
    ? `${posting.department || 'OJT Placement'} • ${posting.slotsRemaining ?? posting.slots_remaining ?? 0} slot(s) remaining`
    : `${posting.department || 'Job Opening'} • ${posting.location || 'Location TBD'}`;

  let state = {
    search: '',
    program: '',
    campus: '',
    readyOnly: false,
    page: 1,
    totalPages: 1,
    candidates: [],
    selectedCandidate: null,
    programs: [],
    campuses: [],
    loading: true,
    sending: false,
  };

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop modal-backdrop--visible';
  backdrop.id = 'invite-candidate-backdrop';
  backdrop.style.zIndex = '1100';

  backdrop.innerHTML = `
    <div class="modal modal--visible" style="max-width:860px;width:96%;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,0.28);background:#ffffff;">
      <div style="height:4px;background:linear-gradient(90deg,#005930,#10b981);"></div>
      <div style="padding:18px 24px;border-bottom:1px solid #e2e8f0;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;min-width:0;">
          <div style="width:42px;height:42px;border-radius:11px;background:rgba(0,89,48,0.1);color:#005930;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${icon(isOjt ? 'graduationCap' : 'briefcase', 20)}
          </div>
          <div style="min-width:0;">
            <h3 style="margin:0;font-size:1.12rem;font-weight:800;color:#0f172a;">
              ${isOjt ? 'Invite Student to OJT Posting' : 'Invite Candidate to Job Listing'}
            </h3>
            <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              <strong>${escapeHtml(title)}</strong> &middot; ${escapeHtml(subtitle)}
            </p>
          </div>
        </div>
        <button type="button" class="modal__close" id="icm-close" aria-label="Close">${icon('x', 20)}</button>
      </div>

      <div id="icm-body" style="max-height:74vh;overflow-y:auto;padding:18px 24px;background:#f8fafc;"></div>

      <div id="icm-footer" style="padding:12px 24px;border-top:1px solid #e2e8f0;background:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;"></div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();
  backdrop.querySelector('#icm-close').addEventListener('click', close);
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) close();
  });

  let searchTimer = null;

  async function fetchCandidates() {
    state.loading = true;
    render();
    try {
      const params = new URLSearchParams({
        context,
        posting_id: String(posting.id),
        page: String(state.page),
        per_page: '12',
      });
      if (state.search.trim()) params.set('search', state.search.trim());
      if (state.program) params.set('program', state.program);
      if (state.campus) params.set('campus', state.campus);
      if (isOjt && state.readyOnly) params.set('ready_only', '1');

      const res = await apiGet(`/company/candidates?${params.toString()}`, { bypassCache: true, skipDedup: true });
      if (res?.success) {
        state.candidates = Array.isArray(res.data) ? res.data : [];
        state.totalPages = res.meta?.total_pages || 1;
        state.total = res.meta?.total ?? state.candidates.length;
        state.programs = res.meta?.programs || [];
        state.campuses = res.meta?.campuses || [];
      } else {
        state.candidates = [];
        state.error = res?.message || 'Could not load candidates.';
      }
    } catch {
      state.candidates = [];
      state.error = 'Network error while loading candidates.';
    }
    state.loading = false;
    render();
  }

  function render() {
    const body = backdrop.querySelector('#icm-body');
    const footer = backdrop.querySelector('#icm-footer');
    if (!body || !footer) return;

    if (state.selectedCandidate) {
      const c = state.selectedCandidate;
      const defaultMsg = isOjt
        ? `Hi ${c.name.split(' ')[0]}, we reviewed your CHMSU profile and would like to invite you for our "${title}" OJT slot. Please accept if you are interested so your coordinator can issue the endorsement letter.`
        : `Hi ${c.name.split(' ')[0]}, we reviewed your profile and would like to invite you to consider our "${title}" opening. Let us know if you would like to proceed to review and interview!`;
      const warnHtml = isOjt && Array.isArray(c.warnings) && c.warnings.length
        ? `<div style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:0.79rem;color:#92400e;display:flex;gap:8px;align-items:flex-start;">
             <span style="flex-shrink:0;margin-top:1px;">${icon('alertCircle', 15)}</span>
             <div><strong>Pre-Deployment Docs Not Yet Verified:</strong> ${escapeHtml(c.warnings[0])}</div>
           </div>`
        : '';

      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:14px;">
          <button type="button" id="icm-back-btn" class="btn btn--outline btn--sm" style="align-self:flex-start;gap:5px;">
            ${icon('arrowLeft', 13)} Back to candidate list
          </button>

          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <div style="width:48px;height:48px;border-radius:50%;background:#005930;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
              ${c.avatar_url
                ? `<img src="${escapeHtml(directStorageUrl(c.avatar_url))}" alt="${escapeHtml(c.name)}" style="width:100%;height:100%;object-fit:cover;" />`
                : escapeHtml((c.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase())}
            </div>
            <div style="flex:1;min-width:180px;">
              <div style="font-weight:800;font-size:1rem;color:#0f172a;">${escapeHtml(c.name)}</div>
              <div style="font-size:0.8rem;color:#64748b;">${escapeHtml(c.program || c.role)}${c.year_level ? ` &middot; ${escapeHtml(c.year_level)}` : ''}${c.campus ? ` &middot; ${escapeHtml(c.campus)}` : ''}</div>
              <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                ${getMatchBadge(c.match_score, c.match_recommendation)}
                ${isOjt ? getRequirementPill(c) : ''}
              </div>
            </div>
            <a href="./student-profile.html?student=${c.id}" target="_blank" rel="noopener" class="btn btn--outline btn--sm" style="gap:5px;">
              ${icon('externalLink', 13)} View Portfolio
            </a>
          </div>

          ${warnHtml}

          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;">
            <label for="icm-message" style="display:block;font-size:0.82rem;font-weight:700;color:#0f172a;margin-bottom:6px;">
              Personal Invitation Message <span style="color:#dc2626;">*</span>
            </label>
            <textarea id="icm-message" rows="4" maxlength="1000" style="width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:0.86rem;resize:vertical;">${escapeHtml(defaultMsg)}</textarea>
            <p style="margin:6px 0 0;font-size:0.75rem;color:#64748b;">
              ${isOjt
                ? 'Sending an invitation notifies the student. They must accept first before the OJT Coordinator is notified to upload an endorsement letter. No slot is deducted until accepted and approved.'
                : 'Sending an invitation notifies the candidate. They must accept before moving into your active review/interview pipeline.'}
            </p>
            <p id="icm-error" style="margin:8px 0 0;font-size:0.8rem;color:#dc2626;font-weight:600;"></p>
          </div>
        </div>
      `;

      footer.innerHTML = `
        <button type="button" class="btn btn--outline" id="icm-cancel-btn">Cancel</button>
        <button type="button" class="btn btn--primary" id="icm-send-btn" style="background:#005930;border-color:#005930;gap:6px;" ${state.sending ? 'disabled' : ''}>
          ${icon('send', 14)} ${state.sending ? 'Sending...' : 'Send Invitation'}
        </button>
      `;

      body.querySelector('#icm-back-btn')?.addEventListener('click', () => {
        state.selectedCandidate = null;
        render();
      });
      footer.querySelector('#icm-cancel-btn')?.addEventListener('click', close);
      footer.querySelector('#icm-send-btn')?.addEventListener('click', async () => {
        const msgInput = body.querySelector('#icm-message');
        const errEl = body.querySelector('#icm-error');
        const msg = (msgInput?.value || '').trim();
        if (msg.length < 5) {
          errEl.textContent = 'Please enter at least 5 characters for your invitation message.';
          return;
        }
        state.sending = true;
        errEl.textContent = '';
        const sendBtn = footer.querySelector('#icm-send-btn');
        sendBtn.disabled = true;
        sendBtn.innerHTML = `${icon('loader', 14)} Sending...`;

        try {
          const url = isOjt
            ? `/company/ojt-postings/${posting.id}/invite-student`
            : `/company/jobs/${posting.id}/invite-candidate`;
          const payload = isOjt
            ? { student_user_id: c.id, message: msg }
            : { candidate_user_id: c.id, message: msg };

          const res = await apiPost(url, payload);
          if (res?.success) {
            showToast(res.message || `Invitation sent to ${c.name}!`, 'success');
            if (typeof onInvited === 'function') onInvited(res);
            state.selectedCandidate = null;
            await fetchCandidates();
          } else {
            errEl.textContent = res?.message || 'Unable to send invitation.';
            sendBtn.disabled = false;
            sendBtn.innerHTML = `${icon('send', 14)} Send Invitation`;
          }
        } catch {
          errEl.textContent = 'Network error while sending invitation.';
          sendBtn.disabled = false;
          sendBtn.innerHTML = `${icon('send', 14)} Send Invitation`;
        }
        state.sending = false;
      });
      return;
    }

    // ── Candidate Browse View ──
    const filterHtml = `
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <div style="position:relative;flex:1;min-width:210px;">
          <input type="text" id="icm-search" value="${escapeHtml(state.search)}" placeholder="Search name, program, or skill..." style="width:100%;height:36px;padding:0 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.84rem;" />
        </div>
        <select id="icm-program" style="height:36px;padding:0 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.82rem;max-width:220px;">
          <option value="">All Programs</option>
          ${state.programs.map(p => `<option value="${escapeHtml(p)}" ${state.program === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
        </select>
        <select id="icm-campus" style="height:36px;padding:0 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.82rem;max-width:170px;">
          <option value="">All Campuses</option>
          ${state.campuses.map(cm => `<option value="${escapeHtml(cm)}" ${state.campus === cm ? 'selected' : ''}>${escapeHtml(cm)}</option>`).join('')}
        </select>
        ${isOjt ? `
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.79rem;font-weight:600;color:#334155;cursor:pointer;white-space:nowrap;">
            <input type="checkbox" id="icm-ready-only" ${state.readyOnly ? 'checked' : ''} />
            Docs Verified Only
          </label>
        ` : ''}
      </div>
    `;

    let listHtml = '';
    if (state.loading) {
      listHtml = `<div style="padding:36px;text-align:center;color:#64748b;font-size:0.86rem;">Loading eligible candidates...</div>`;
    } else if (state.error) {
      listHtml = `<div style="padding:32px;text-align:center;color:#dc2626;font-size:0.86rem;">${escapeHtml(state.error)}</div>`;
    } else if (!state.candidates.length) {
      listHtml = `
        <div style="padding:40px 20px;text-align:center;background:#ffffff;border:1px dashed #cbd5e1;border-radius:12px;">
          <div style="color:#64748b;margin-bottom:8px;">${icon('users', 28)}</div>
          <p style="margin:0;font-weight:700;color:#0f172a;font-size:0.92rem;">No matching candidates found</p>
          <p style="margin:4px 0 0;font-size:0.8rem;color:#64748b;">Try clearing filters or searching a different skill or program.</p>
        </div>
      `;
    } else {
      listHtml = `<div style="display:flex;flex-direction:column;gap:10px;">
        ${state.candidates.map(c => {
          const initials = (c.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
          const roleBadge = !isOjt ? `<span style="background:#f1f5f9;color:#334155;font-size:0.68rem;font-weight:700;padding:2px 7px;border-radius:99px;text-transform:capitalize;">${escapeHtml(c.role)}</span>` : '';
          let statusTag = '';
          if (c.already_invited) {
            statusTag = `<span style="background:rgba(139,92,246,0.1);color:#6d28d9;border:1px solid rgba(139,92,246,0.25);font-size:0.7rem;font-weight:700;padding:3px 9px;border-radius:99px;">Invited</span>`;
          } else if (c.already_applied) {
            statusTag = `<span style="background:rgba(59,130,246,0.1);color:#1d4ed8;border:1px solid rgba(59,130,246,0.25);font-size:0.7rem;font-weight:700;padding:3px 9px;border-radius:99px;">In Pipeline</span>`;
          } else if (!c.can_invite && c.ineligible_reason) {
            statusTag = `<span style="background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;font-size:0.69rem;font-weight:600;padding:3px 9px;border-radius:99px;" title="${escapeHtml(c.ineligible_reason)}">Unavailable</span>`;
          }

          return `
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:13px 16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;${!c.can_invite ? 'opacity:0.75;' : ''}">
              <div style="width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#005930,#10b981);color:#fff;font-weight:800;font-size:0.88rem;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
                ${c.avatar_url
                  ? `<img src="${escapeHtml(directStorageUrl(c.avatar_url))}" alt="${escapeHtml(c.name)}" style="width:100%;height:100%;object-fit:cover;" />`
                  : escapeHtml(initials)}
              </div>
              <div style="flex:1;min-width:220px;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:0.92rem;color:#0f172a;">${escapeHtml(c.name)}</strong>
                  ${roleBadge}
                  ${statusTag}
                </div>
                <div style="font-size:0.78rem;color:#475569;margin-top:2px;">
                  ${escapeHtml(c.program || 'CHMSU Candidate')}${c.year_level ? ` &middot; ${escapeHtml(c.year_level)}` : ''}${c.campus ? ` &middot; ${escapeHtml(c.campus)}` : ''}
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px;">
                  ${getMatchBadge(c.match_score, c.match_recommendation)}
                  ${isOjt ? getRequirementPill(c) : ''}
                  ${isOjt && c.remaining_hours != null ? `<span style="font-size:0.69rem;color:#64748b;font-weight:600;">${c.remaining_hours}h remaining</span>` : ''}
                </div>
                ${(c.skills || []).length ? `
                  <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">
                    ${c.skills.slice(0, 5).map(s => `<span style="font-size:0.68rem;padding:1px 7px;border-radius:6px;background:#f1f5f9;color:#334155;">${escapeHtml(s)}</span>`).join('')}
                    ${c.skills.length > 5 ? `<span style="font-size:0.68rem;color:#64748b;">+${c.skills.length - 5}</span>` : ''}
                  </div>
                ` : ''}
                ${!c.can_invite && c.ineligible_reason ? `<div style="font-size:0.72rem;color:#b91c1c;margin-top:4px;">${escapeHtml(c.ineligible_reason)}</div>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <a href="./student-profile.html?student=${c.id}" target="_blank" rel="noopener" class="btn btn--outline btn--sm" style="gap:4px;">
                  ${icon('eye', 13)} Portfolio
                </a>
                <button type="button" class="btn btn--primary btn--sm icm-select-btn" data-id="${c.id}" ${!c.can_invite ? 'disabled' : ''} style="background:#005930;border-color:#005930;gap:4px;${!c.can_invite ? 'opacity:0.45;cursor:not-allowed;' : ''}">
                  ${icon('send', 13)} ${c.already_invited ? 'Invited' : 'Invite'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>`;
    }

    body.innerHTML = filterHtml + listHtml;

    footer.innerHTML = `
      <span style="font-size:0.78rem;color:#64748b;">
        ${state.loading ? '' : `${state.total ?? state.candidates.length} candidate(s) found &middot; Page ${state.page} of ${state.totalPages}`}
      </span>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" class="btn btn--outline btn--sm" id="icm-prev" ${state.page <= 1 ? 'disabled' : ''}>Prev</button>
        <button type="button" class="btn btn--outline btn--sm" id="icm-next" ${state.page >= state.totalPages ? 'disabled' : ''}>Next</button>
        <button type="button" class="btn btn--ghost btn--sm" id="icm-close-foot">Close</button>
      </div>
    `;

    // Bind filters
    const searchEl = body.querySelector('#icm-search');
    searchEl?.addEventListener('input', () => {
      state.search = searchEl.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.page = 1;
        fetchCandidates();
      }, 280);
    });

    body.querySelector('#icm-program')?.addEventListener('change', (e) => {
      state.program = e.target.value;
      state.page = 1;
      fetchCandidates();
    });

    body.querySelector('#icm-campus')?.addEventListener('change', (e) => {
      state.campus = e.target.value;
      state.page = 1;
      fetchCandidates();
    });

    body.querySelector('#icm-ready-only')?.addEventListener('change', (e) => {
      state.readyOnly = e.target.checked;
      state.page = 1;
      fetchCandidates();
    });

    body.querySelectorAll('.icm-select-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cand = state.candidates.find(c => String(c.id) === btn.dataset.id);
        if (cand && cand.can_invite) {
          state.selectedCandidate = cand;
          render();
        }
      });
    });

    footer.querySelector('#icm-prev')?.addEventListener('click', () => {
      if (state.page > 1) { state.page--; fetchCandidates(); }
    });
    footer.querySelector('#icm-next')?.addEventListener('click', () => {
      if (state.page < state.totalPages) { state.page++; fetchCandidates(); }
    });
    footer.querySelector('#icm-close-foot')?.addEventListener('click', close);
  }

  fetchCandidates();
}
