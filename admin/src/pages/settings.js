/* ── Settings Page — Admin Portal (Redesigned) ── */
import { getState, setState } from '../store.js';
import { icon, renderIcons } from '../components/icons.js';
import { clearCache, storageUrl, apiUpload, apiGet, apiPost, apiPut, apiDelete } from '../api/client.js';

export default function SettingsPage(container) {
  const theme = getState('ui.theme');
  const user = getState('user') || {};
  const avatarSrc = user.avatar || user.avatar_url;
  const avatarHtml = avatarSrc
    ? `<img src="${storageUrl(avatarSrc)}" alt="${user.name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.onerror=null;this.parentElement.textContent='${user.initials || 'AD'}';" />`
    : (user.initials || 'AD');

  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-header__title">Settings</h1>
      <p class="page-header__subtitle">System preferences and configuration</p>
    </div>

    <div style="display:grid;grid-template-columns:250px 1fr;gap:var(--space-5);align-items:start;">
      <div class="card" style="position:sticky;top:calc(var(--navbar-height) + var(--space-6));">
        <div class="card__body" style="padding:var(--space-2) 0;">
          <nav style="display:flex;flex-direction:column;">
            <a href="#general" class="settings-nav-link settings-nav-link--active" data-section="general" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('settings', 15)} General</a>
            <a href="#ojt-hours" class="settings-nav-link" data-section="ojt-hours" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('clock', 15)} OJT Hours</a>
            <a href="#appearance" class="settings-nav-link" data-section="appearance" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('palette', 15)} Appearance</a>
            <a href="#notifications" class="settings-nav-link" data-section="notifications" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('bell', 15)} Notifications</a>
            <a href="#security" class="settings-nav-link" data-section="security" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('lock', 15)} Security</a>
            <a href="#system" class="settings-nav-link" data-section="system" style="display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:var(--text-sm);color:var(--text-secondary);text-decoration:none;border-radius:var(--radius-md);transition:all 0.15s;">${icon('server', 15)} System</a>
          </nav>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:var(--space-5);">
        <!-- Administrator Profile Photo -->
        <div class="card" id="section-admin-profile">
          <div class="card__header"><h3 class="card__title">${icon('users', 16)} Administrator Profile Photo</h3></div>
          <div class="card__body" style="display:flex;align-items:center;gap:20px;padding:20px;">
            <div id="admin-settings-avatar-box" style="width:72px;height:72px;border-radius:50%;overflow:hidden;background:var(--color-primary-bg, #E8F5E9);color:var(--color-primary, #005930);display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:700;flex-shrink:0;border:2px solid var(--border-default);">
              ${avatarHtml}
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <span style="font-weight:600;font-size:0.95rem;color:var(--text-primary);">${user.name || 'System Administrator'}</span>
              <span style="font-size:0.8rem;color:var(--text-secondary);">Upload a new photo for your administrative profile (JPG, PNG, WebP up to 5MB).</span>
              <div style="margin-top:6px;">
                <label class="btn btn--primary btn--sm" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                  ${icon('camera', 14)} <span>Upload New Photo</span>
                  <input type="file" id="admin-avatar-upload" accept="image/png,image/jpeg,image/webp,image/gif" hidden />
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- General -->
        <div class="card" id="section-general">
          <div class="card__header"><h3 class="card__title">${icon('settings', 16)} General</h3></div>
          <div class="card__body" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Institution Name</label>
              <input class="form-input" value="CHMSU — College of Information & Computing Sciences" />
            </div>
            <div class="form-group">
              <label class="form-label">System Email</label>
              <input class="form-input" type="email" value="admin@chmsu.edu.ph" />
            </div>
            <div class="form-group">
              <label class="form-label">Academic Year</label>
              <select class="form-select"><option>2024–2025</option><option>2023–2024</option></select>
            </div>
          </div>
        </div>

        <!-- OJT Required Hours -->
        <div class="card" id="section-ojt-hours">
          <div class="card__header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <h3 class="card__title">${icon('clock', 16)} OJT Required Hours</h3>
            <span class="badge badge--primary" id="admin-ohs-global-badge">Loading…</span>
          </div>
          <div class="card__body" id="admin-ohs-body" style="display:flex;flex-direction:column;gap:16px;">
            <p style="margin:0;font-size:var(--text-sm);color:var(--text-secondary);">Loading OJT hour configuration…</p>
          </div>
        </div>

        <!-- Appearance -->
        <div class="card" id="section-appearance">
          <div class="card__header"><h3 class="card__title">${icon('palette', 16)} Appearance</h3></div>
          <div class="card__body" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Theme</label>
              <div style="display:flex;gap:10px;">
                <label style="display:flex;align-items:center;gap:6px;padding:10px 16px;border:2px solid ${theme === 'light' ? 'var(--color-primary)' : 'var(--border-default)'};border-radius:var(--radius-lg);cursor:pointer;font-size:var(--text-sm);">
                  <input type="radio" name="theme" value="light" ${theme === 'light' ? 'checked' : ''} /> ${icon('sun', 14)} Light
                </label>
                <label style="display:flex;align-items:center;gap:6px;padding:10px 16px;border:2px solid ${theme === 'dark' ? 'var(--color-primary)' : 'var(--border-default)'};border-radius:var(--radius-lg);cursor:pointer;font-size:var(--text-sm);">
                  <input type="radio" name="theme" value="dark" ${theme === 'dark' ? 'checked' : ''} /> ${icon('moon', 14)} Dark
                </label>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Accent Color</label>
              <div style="display:flex;gap:8px;">
                ${['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'].map(c => `<button class="color-swatch" style="width:28px;height:28px;border-radius:50%;background:${c};border:2px solid ${c === '#6366F1' ? '#fff' : 'transparent'};box-shadow:0 0 0 2px ${c === '#6366F1' ? c : 'transparent'};cursor:pointer;transition:all 0.15s;"></button>`).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Notifications -->
        <div class="card" id="section-notifications">
          <div class="card__header"><h3 class="card__title">${icon('bell', 16)} Notifications</h3></div>
          <div class="card__body" style="display:flex;flex-direction:column;gap:14px;">
            ${[
              { label: 'Email Notifications', desc: 'Receive email for approvals and system alerts', on: true },
              { label: 'Push Notifications', desc: 'Browser push for real-time updates', on: true },
              { label: 'Weekly Digest', desc: 'Summary email every Monday', on: false },
              { label: 'New Company Registration', desc: 'Notify when companies register', on: true },
            ].map(n => `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-default);">
                <div>
                  <div style="font-size:var(--text-sm);font-weight:var(--weight-medium);">${n.label}</div>
                  <div style="font-size:var(--text-xs);color:var(--text-tertiary);">${n.desc}</div>
                </div>
                <label class="toggle">
                  <input type="checkbox" ${n.on ? 'checked' : ''} /><span class="toggle__track"><span class="toggle__thumb"></span></span>
                </label>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Security -->
        <div class="card" id="section-security">
          <div class="card__header"><h3 class="card__title">${icon('lock', 16)} Security</h3></div>
          <div class="card__body" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Password Policy</label>
              <select class="form-select"><option>Minimum 8 characters, mixed case + number</option><option>Minimum 12 characters, mixed case + number + symbol</option></select>
            </div>
            <div class="form-group">
              <label class="form-label">Session Timeout</label>
              <select class="form-select"><option>30 minutes</option><option>1 hour</option><option>2 hours</option></select>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;">
              <div>
                <div style="font-size:var(--text-sm);font-weight:var(--weight-medium);">Two-Factor Authentication</div>
                <div style="font-size:var(--text-xs);color:var(--text-tertiary);">Require 2FA for admin accounts</div>
              </div>
              <label class="toggle"><input type="checkbox" checked /><span class="toggle__track"><span class="toggle__thumb"></span></span></label>
            </div>
          </div>
        </div>

        <!-- System -->
        <div class="card" id="section-system">
          <div class="card__header"><h3 class="card__title">${icon('server', 16)} System</h3></div>
          <div class="card__body" style="display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;font-size:var(--text-sm);">
              <span style="color:var(--text-secondary);">Version</span><span style="font-weight:var(--weight-semibold);">2.1.0</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;font-size:var(--text-sm);">
              <span style="color:var(--text-secondary);">Environment</span><span class="badge badge--info">Production</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;font-size:var(--text-sm);">
              <span style="color:var(--text-secondary);">Database</span><span class="badge badge--success">Connected</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;font-size:var(--text-sm);">
              <span style="color:var(--text-secondary);">Last Backup</span><span style="font-weight:var(--weight-semibold);">Today, 6:00 AM</span>
            </div>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button class="btn btn--outline btn--sm" id="btn-clear-cache">${icon('refresh-cw', 14)} <span>Clear Cache</span></button>
              <button class="btn btn--outline btn--sm" style="color:var(--color-error);border-color:var(--color-error);">${icon('trash', 14)} Purge Logs</button>
            </div>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;padding-bottom:var(--space-6);">
          <button class="btn btn--outline">Cancel</button>
          <button class="btn btn--primary">${icon('check', 14)} Save Changes</button>
        </div>
      </div>
    </div>
  `;

  renderIcons();

  /* Admin Avatar Upload */
  const avatarUpload = container.querySelector('#admin-avatar-upload');
  avatarUpload?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Photo file size is too large. Maximum allowed size is 5 MB.');
      return;
    }

    const form = new FormData();
    form.append('avatar', file);

    const box = container.querySelector('#admin-settings-avatar-box');
    if (box) {
      const reader = new FileReader();
      reader.onload = ev => {
        box.innerHTML = `<img src="${ev.target.result}" alt="Preview" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />`;
      };
      reader.readAsDataURL(file);
    }

    try {
      const res = await apiUpload('/auth/avatar', form);
      if (res?.avatar_url) {
        const photoUrl = storageUrl(res.avatar_url);
        const currentUser = getState('user') || {};
        currentUser.avatar = photoUrl;
        currentUser.avatar_url = photoUrl;
        setState('user', currentUser);
        try {
          const cached = JSON.parse(localStorage.getItem('hireme_user') || '{}');
          cached.avatar_url = photoUrl;
          localStorage.setItem('hireme_user', JSON.stringify(cached));
        } catch (_) {}

        const newImg = `<img src="${photoUrl}" alt="${currentUser.name || 'Admin'}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" onerror="this.onerror=null;this.parentElement.textContent='${currentUser.initials || 'AD'}';" />`;
        if (box) box.innerHTML = newImg;
        document.querySelectorAll('.navbar__avatar').forEach(el => { el.innerHTML = newImg; });

        alert('Administrator profile photo updated successfully!');
      } else {
        alert(res?.message || 'Failed to update profile photo.');
      }
    } catch {
      alert('Error uploading profile photo. Check connection and try again.');
    } finally {
      e.target.value = '';
    }
  });

  /* Clear Cache Button */
  const clearBtn = container.querySelector('#btn-clear-cache');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      clearCache();
      const span = clearBtn.querySelector('span');
      if (span) span.textContent = 'Cache Cleared!';
      clearBtn.style.borderColor = 'var(--color-success, #10B981)';
      clearBtn.style.color = 'var(--color-success, #10B981)';
      setTimeout(() => {
        if (span) span.textContent = 'Clear Cache';
        clearBtn.style.borderColor = '';
        clearBtn.style.color = '';
      }, 2000);
    });
  }

  /* Theme Radio */
  container.querySelectorAll('input[name="theme"]').forEach(radio => {
    radio.addEventListener('change', () => {
      setState('ui.theme', radio.value);
      document.documentElement.setAttribute('data-theme', radio.value);
      localStorage.setItem('admin-theme', radio.value);
    });
  });

  /* Settings Nav */
  container.querySelectorAll('.settings-nav-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      container.querySelectorAll('.settings-nav-link').forEach(l => { l.style.background = ''; l.style.color = 'var(--text-secondary)'; l.style.fontWeight = ''; });
      link.style.background = 'var(--bg-secondary)';
      link.style.color = 'var(--text-primary)';
      link.style.fontWeight = 'var(--weight-semibold)';
      const section = container.querySelector(`#section-${link.dataset.section}`);
      if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  /* Activate first nav link */
  const firstLink = container.querySelector('.settings-nav-link--active');
  if (firstLink) { firstLink.style.background = 'var(--bg-secondary)'; firstLink.style.color = 'var(--text-primary)'; firstLink.style.fontWeight = 'var(--weight-semibold)'; }

  /* ── OJT Required Hours Settings (Global Default + Program/Campus Overrides) ── */
  initAdminOjtHoursSection(container);
}

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function initAdminOjtHoursSection(container) {
  const body = container.querySelector('#admin-ohs-body');
  const badge = container.querySelector('#admin-ohs-global-badge');
  if (!body) return;

  async function reload() {
    try {
      const res = await apiGet('/admin/ojt-hour-settings');
      if (!res?.success || !res?.data) throw new Error(res?.message || 'Unable to load settings.');
      render(res.data);
    } catch (err) {
      if (badge) badge.textContent = 'Unavailable';
      body.innerHTML = `<div style="padding:12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:var(--text-sm);">${escHtml(err?.message || 'Failed to load OJT hour settings.')}</div>`;
    }
  }

  function showConfirmModal({ scope, course, campus, companyHours, supervisorHours, reason, applyToExisting }, previewData) {
    document.getElementById('admin-ohs-confirm-bd')?.remove();
    const bd = document.createElement('div');
    bd.id = 'admin-ohs-confirm-bd';
    bd.className = 'modal-backdrop modal-backdrop--visible';
    bd.style.cssText = 'z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;';
    const scopeLabel = scope === 'global'
      ? 'Global Default (all programs without a custom override)'
      : `${course}${campus ? ` — ${campus}` : ' (All Campuses)'}`;
    const conflictsHtml = previewData.conflicting_postings_count > 0
      ? `<div style="padding:10px 12px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;color:#92400e;font-size:0.82rem;margin-top:12px;">
          <strong>Warning:</strong> ${previewData.conflicting_postings_count} open OJT posting(s) currently list fewer hours than ${previewData.total_required_hours}h. Students may be blocked from applying until those postings are updated.
          <ul style="margin:6px 0 0 18px;padding:0;">
            ${previewData.conflicting_postings.map(c => `<li>${escHtml(c.title)} (${escHtml(c.company_name)}) — ${escHtml(c.duration)}</li>`).join('')}
          </ul>
        </div>`
      : '';

    bd.innerHTML = `
      <div class="modal modal--visible" style="max-width:540px;width:100%;border-radius:14px;overflow:hidden;">
        <div class="modal__header" style="padding:16px 20px;border-bottom:1px solid var(--border-default);display:flex;justify-content:space-between;align-items:center;">
          <h3 style="margin:0;font-size:1rem;font-weight:700;">Confirm OJT Hours Update</h3>
          <button type="button" class="btn btn--ghost btn--sm" id="aohs-close">${icon('x', 15)}</button>
        </div>
        <div class="modal__body" style="padding:18px 20px;font-size:0.88rem;line-height:1.6;">
          <div style="background:var(--bg-secondary);border:1px solid var(--border-default);border-radius:10px;padding:12px 14px;">
            <div><strong>Scope:</strong> ${escHtml(scopeLabel)}</div>
            <div><strong>New Target:</strong> ${previewData.total_required_hours}h (${previewData.company_required_hours}h company + ${previewData.supervisor_required_hours}h coordinator)</div>
            <div><strong>Reason:</strong> ${escHtml(reason)}</div>
            <hr style="border:none;border-top:1px solid var(--border-default);margin:8px 0;" />
            <div><strong>Active students updated now:</strong> ${previewData.affected_active_records}</div>
            <div><strong>Newly eligible for graduation/promotion:</strong> ${previewData.newly_eligible_count} <span style="font-size:0.78rem;color:var(--text-secondary);">(status stays active)</span></div>
            <div><strong>Already over new cap:</strong> ${previewData.over_cap_count} <span style="font-size:0.78rem;color:var(--text-secondary);">(logged hours kept, capped at 100%)</span></div>
            <div><strong>Graduated alumni untouched:</strong> ${previewData.excluded_alumni_count}</div>
            ${scope === 'global' || !campus ? `<div><strong>Excluded (custom override kept):</strong> ${previewData.excluded_override_count}</div>` : ''}
          </div>
          ${conflictsHtml}
        </div>
        <div class="modal__footer" style="padding:12px 20px;border-top:1px solid var(--border-default);display:flex;justify-content:flex-end;gap:8px;background:var(--bg-secondary);">
          <button type="button" class="btn btn--outline btn--sm" id="aohs-cancel">Cancel</button>
          <button type="button" class="btn btn--primary btn--sm" id="aohs-confirm">${icon('checkCircle', 14)} Confirm &amp; Apply</button>
        </div>
      </div>
    `;
    document.body.appendChild(bd);
    const close = () => bd.remove();
    bd.querySelector('#aohs-close').addEventListener('click', close);
    bd.querySelector('#aohs-cancel').addEventListener('click', close);
    bd.querySelector('#aohs-confirm').addEventListener('click', async () => {
      const btn = bd.querySelector('#aohs-confirm');
      btn.disabled = true;
      btn.textContent = 'Applying…';
      try {
        const res = await apiPut('/admin/ojt-hour-settings', {
          scope,
          course: scope === 'program' ? course : null,
          campus: scope === 'program' ? (campus || null) : null,
          company_required_hours: companyHours,
          supervisor_required_hours: supervisorHours,
          apply_to_existing: applyToExisting,
          change_reason: reason,
        });
        if (!res?.success) throw new Error(res?.message || 'Save failed.');
        close();
        clearCache();
        await reload();
        alert(res.message || 'OJT hours updated.');
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Confirm & Apply';
        alert(err?.message || 'Unable to save OJT hours.');
      }
    });
  }

  function render(data) {
    const g = data.global;
    const overrides = Array.isArray(data.overrides) ? data.overrides : [];
    const scopes = Array.isArray(data.scopes) ? data.scopes : [];
    if (badge) badge.textContent = `Global: ${g.total_required_hours}h`;

    body.innerHTML = `
      <div style="font-size:var(--text-sm);color:var(--text-secondary);">
        Set the university-wide OJT hour target (split between <strong>Host Company DTR</strong> and <strong>Coordinator Events/Seminars</strong>).
        Program &amp; campus overrides always take precedence over the global default. Already-graduated alumni and historical pull-out/emergency snapshots are never modified.
      </div>

      <div id="aohs-global-err" style="display:none;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:var(--text-sm);"></div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;">
        <div class="form-group">
          <label class="form-label">Company DTR Hours</label>
          <input type="number" id="aohs-g-comp" class="form-input" min="1" max="2000" value="${g.company_required_hours}" />
        </div>
        <div class="form-group">
          <label class="form-label">Coordinator Hours</label>
          <input type="number" id="aohs-g-sup" class="form-input" min="0" max="1000" value="${g.supervisor_required_hours}" />
        </div>
        <div class="form-group">
          <label class="form-label">Total Required</label>
          <input type="text" id="aohs-g-total" class="form-input" value="${g.total_required_hours} hrs" readonly style="font-weight:700;background:var(--bg-secondary);" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Reason for Change <span style="color:#dc2626;">*</span></label>
        <input type="text" id="aohs-g-reason" class="form-input" placeholder="e.g., Updated university OJT curriculum requirement" />
      </div>

      <label style="display:flex;align-items:center;gap:8px;font-size:var(--text-sm);cursor:pointer;">
        <input type="checkbox" id="aohs-g-apply" checked />
        <span>Apply to all current active &amp; future students (excluding programs with custom overrides and already-graduated alumni)</span>
      </label>

      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <span style="font-size:0.78rem;color:var(--text-tertiary);">
          ${g.updated_at_fmt ? `Last updated ${escHtml(g.updated_at_fmt)}${g.updated_by ? ` by ${escHtml(g.updated_by)}` : ''}` : 'Default configuration'}
        </span>
        <button type="button" class="btn btn--primary btn--sm" id="aohs-g-save">${icon('eye', 14)} Preview &amp; Save Global</button>
      </div>

      <hr style="border:none;border-top:1px solid var(--border-default);margin:4px 0;" />

      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <h4 style="margin:0;font-size:0.92rem;font-weight:700;">Program &amp; Campus Overrides (${overrides.length})</h4>
        </div>
        ${overrides.length === 0
          ? `<p style="margin:0;font-size:var(--text-sm);color:var(--text-secondary);">No custom overrides yet. Every program currently uses the global default (${g.total_required_hours}h).</p>`
          : `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:0.84rem;">
              <thead>
                <tr style="text-align:left;border-bottom:1px solid var(--border-default);color:var(--text-secondary);">
                  <th style="padding:8px 6px;">Program</th>
                  <th style="padding:8px 6px;">Campus</th>
                  <th style="padding:8px 6px;">Hours Split</th>
                  <th style="padding:8px 6px;">Updated</th>
                  <th style="padding:8px 6px;text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${overrides.map(o => `
                  <tr style="border-bottom:1px solid var(--border-default);">
                    <td style="padding:8px 6px;font-weight:600;">${escHtml(o.course)}</td>
                    <td style="padding:8px 6px;">${escHtml(o.campus || 'All Campuses')}</td>
                    <td style="padding:8px 6px;"><strong>${o.total_required_hours}h</strong> <span style="color:var(--text-secondary);">(${o.company_required_hours} + ${o.supervisor_required_hours})</span></td>
                    <td style="padding:8px 6px;color:var(--text-secondary);font-size:0.78rem;">${escHtml(o.updated_by || '—')}</td>
                    <td style="padding:8px 6px;text-align:right;">
                      <button type="button" class="btn btn--outline btn--sm aohs-reset-btn" data-id="${o.id}" data-label="${escHtml(o.course + (o.campus ? ' — ' + o.campus : ''))}" style="color:#dc2626;border-color:#fca5a5;">Reset to Global</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>`
        }

        <div style="margin-top:14px;padding:12px;border:1px solid var(--border-default);border-radius:10px;background:var(--bg-secondary);">
          <div style="font-size:0.84rem;font-weight:600;margin-bottom:8px;">Add or Update Program / Campus Override</div>
          <div style="display:grid;grid-template-columns:1.4fr 1fr 0.7fr 0.7fr;gap:8px;margin-bottom:8px;">
            <input type="text" id="aohs-o-course" class="form-input" list="aohs-course-list" placeholder="Program (e.g. BSIT)" />
            <datalist id="aohs-course-list">${[...new Set(scopes.map(s => s.course))].map(c => `<option value="${escHtml(c)}">`).join('')}</datalist>
            <input type="text" id="aohs-o-campus" class="form-input" list="aohs-campus-list" placeholder="Campus (optional)" />
            <datalist id="aohs-campus-list">${[...new Set(scopes.map(s => s.campus).filter(Boolean))].map(c => `<option value="${escHtml(c)}">`).join('')}</datalist>
            <input type="number" id="aohs-o-comp" class="form-input" min="1" max="2000" value="${g.company_required_hours}" title="Company DTR Hours" />
            <input type="number" id="aohs-o-sup" class="form-input" min="0" max="1000" value="${g.supervisor_required_hours}" title="Coordinator Hours" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="aohs-o-reason" class="form-input" style="flex:1;min-width:180px;" placeholder="Reason for program override (min 5 chars)" />
            <button type="button" class="btn btn--outline btn--sm" id="aohs-o-save">${icon('eye', 14)} Preview &amp; Save Override</button>
          </div>
        </div>
      </div>
    `;

    const gComp = body.querySelector('#aohs-g-comp');
    const gSup = body.querySelector('#aohs-g-sup');
    const gTotal = body.querySelector('#aohs-g-total');
    const syncG = () => { gTotal.value = `${Math.max(0, (parseInt(gComp.value, 10) || 0) + (parseInt(gSup.value, 10) || 0))} hrs`; };
    gComp.addEventListener('input', syncG);
    gSup.addEventListener('input', syncG);

    body.querySelector('#aohs-g-save').addEventListener('click', async () => {
      const errEl = body.querySelector('#aohs-global-err');
      const companyHours = parseInt(gComp.value, 10);
      const supervisorHours = parseInt(gSup.value, 10);
      const reason = body.querySelector('#aohs-g-reason').value.trim();
      const applyToExisting = body.querySelector('#aohs-g-apply').checked;
      if (!companyHours || companyHours < 1 || isNaN(supervisorHours) || supervisorHours < 0 || companyHours + supervisorHours > 2000) {
        errEl.textContent = 'Company hours must be at least 1, coordinator hours 0+, and total at most 2,000.';
        errEl.style.display = 'block';
        return;
      }
      if (reason.length < 5) {
        errEl.textContent = 'Please provide a reason for the change (at least 5 characters).';
        errEl.style.display = 'block';
        return;
      }
      errEl.style.display = 'none';
      const prev = await apiPost('/admin/ojt-hour-settings/preview', {
        scope: 'global',
        company_required_hours: companyHours,
        supervisor_required_hours: supervisorHours,
        apply_to_existing: applyToExisting,
      });
      if (!prev?.success) {
        errEl.textContent = prev?.message || 'Could not preview impact.';
        errEl.style.display = 'block';
        return;
      }
      showConfirmModal({ scope: 'global', companyHours, supervisorHours, reason, applyToExisting }, prev.data);
    });

    body.querySelector('#aohs-o-save').addEventListener('click', async () => {
      const errEl = body.querySelector('#aohs-global-err');
      const course = body.querySelector('#aohs-o-course').value.trim();
      const campus = body.querySelector('#aohs-o-campus').value.trim();
      const companyHours = parseInt(body.querySelector('#aohs-o-comp').value, 10);
      const supervisorHours = parseInt(body.querySelector('#aohs-o-sup').value, 10);
      const reason = body.querySelector('#aohs-o-reason').value.trim();
      if (!course) {
        errEl.textContent = 'Please enter a program name for the override.';
        errEl.style.display = 'block';
        return;
      }
      if (!companyHours || companyHours < 1 || isNaN(supervisorHours) || supervisorHours < 0 || companyHours + supervisorHours > 2000) {
        errEl.textContent = 'Company hours must be at least 1, coordinator hours 0+, and total at most 2,000.';
        errEl.style.display = 'block';
        return;
      }
      if (reason.length < 5) {
        errEl.textContent = 'Please provide a reason for the program override (at least 5 characters).';
        errEl.style.display = 'block';
        return;
      }
      errEl.style.display = 'none';
      const prev = await apiPost('/admin/ojt-hour-settings/preview', {
        scope: 'program',
        course,
        campus: campus || null,
        company_required_hours: companyHours,
        supervisor_required_hours: supervisorHours,
        apply_to_existing: true,
      });
      if (!prev?.success) {
        errEl.textContent = prev?.message || 'Could not preview override impact.';
        errEl.style.display = 'block';
        return;
      }
      showConfirmModal({ scope: 'program', course, campus, companyHours, supervisorHours, reason, applyToExisting: true }, prev.data);
    });

    body.querySelectorAll('.aohs-reset-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm(`Reset override for ${btn.dataset.label} back to the global default (${g.total_required_hours}h)?`)) return;
        const res = await apiDelete(`/admin/ojt-hour-settings/${btn.dataset.id}`);
        if (!res?.success) {
          alert(res?.message || 'Unable to reset override.');
          return;
        }
        clearCache();
        await reload();
        alert(res.message || 'Override reset.');
      });
    });
  }

  await reload();
}
