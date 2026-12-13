/**
 * CHMSU HireMe — Onboarding Wizard (Role-First Dynamic Flow) v2
 * Two-panel layout — professional redesign
 *   Student:   Role → Academic Info → Photo
 *   Graduate:  Role → Graduate Profile → Photo
 */

import './styles/variables.css';
import './styles/reset.css';
import './styles/login.css';
import './styles/onboarding.css';
import { icon } from './icons.js';

/* ── Year constants ── */
const CURRENT_YEAR = new Date().getFullYear();
const AUTO_BATCH   = `${CURRENT_YEAR}-${CURRENT_YEAR + 1}`;

/* ── SVG shorthand ── */
const svg = {
  graduationCap: icon('briefcase', 24),
  shield: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  building: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/></svg>`,
  mapPin: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  sparkle: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  check: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  arrowRight: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  arrowLeft: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`,
};

/* ── Theme ── */
const savedTheme = localStorage.getItem('hireme-theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

/* ── CHMSU Student ID Generator ── */
function generateChmsuStudentId(fullName, birthDate, middleName) {
  if (!birthDate) return '';
  // Support YYYY-MM-DD input
  const partsDate = String(birthDate).split('-');
  if (partsDate.length !== 3) return '';
  const yyyy = partsDate[0];
  const mm   = partsDate[1].padStart(2, '0');
  const dd   = partsDate[2].padStart(2, '0');
  const yy   = yyyy.slice(-2);
  const datePart = `${mm}${dd}${yy}`;

  const cleanName = (fullName || '').trim();
  const parts = cleanName.split(/\s+/).filter(Boolean);
  let firstInitial = 'X';
  let middleInitial = 'X';
  let lastInitial = 'X';

  if (parts.length === 1) {
    lastInitial = parts[0][0].toUpperCase();
    firstInitial = lastInitial;
  } else if (parts.length === 2) {
    firstInitial = parts[0][0].toUpperCase();
    lastInitial = parts[1][0].toUpperCase();
    if (middleName && middleName.trim()) {
      middleInitial = middleName.trim()[0].toUpperCase();
    }
  } else if (parts.length >= 3) {
    firstInitial = parts[0][0].toUpperCase();
    lastInitial = parts[parts.length - 1][0].toUpperCase();
    if (middleName && middleName.trim()) {
      middleInitial = middleName.trim()[0].toUpperCase();
    } else {
      const candidateMiddle = parts[1].replace(/[^A-Za-z]/g, '');
      if (candidateMiddle) {
        middleInitial = candidateMiddle[0].toUpperCase();
      }
    }
  }

  const initials = `${lastInitial}${firstInitial}${middleInitial}`;
  return `${initials}${datePart}00`;
}

/* ── State ── */
let currentStep = 0;
let direction = 1;

const formData = {
  userType: '',
  avatar: null,
  // Student
  school: 'Carlos Hilado Memorial State University',
  campus: 'Alijis Campus',
  program: 'Bachelor of Science in Information Technology',
  yearLevel: '4th Year',
  section: '',
  batch: AUTO_BATCH,
  birthDate: '',
  middleName: '',
  studentId: '',
  // Graduate
  graduateStudentId: '',
  graduateYearGraduated: '',
  graduateCampus: 'Alijis Campus',
  graduateCourse: 'Bachelor of Science in Information Technology',
  graduateSection: '',
  graduateEmploymentStatus: 'looking'
};

/* ── Per-role step definitions ── */
const ROLE_STEPS = {
  student:  ['role', 'security', 'student-info', 'photo'],
  graduate: ['role', 'security', 'graduate-info', 'photo'],
};

const STEP_META = {
  'role':         { label: 'Role',     name: 'Choose Role' },
  'security':     { label: 'Security', name: 'Backup Password' },
  'student-info': { label: 'Details',  name: 'Academic Info' },
  'graduate-info':{ label: 'Details',  name: 'Graduate Profile' },
  'photo':        { label: 'Photo',    name: 'Profile Photo' },
};

let oauthSecurityStepActive = null;

function shouldShowSecurityStep() {
  if (oauthSecurityStepActive !== null) {
    return oauthSecurityStepActive;
  }
  const hasRegularSignup = Boolean(sessionStorage.getItem('hireme-signup'));
  if (hasRegularSignup) {
    oauthSecurityStepActive = false;
    return false;
  }

  const cachedUserStr = localStorage.getItem('hireme_user');
  if (!cachedUserStr) {
    oauthSecurityStepActive = false;
    return false;
  }
  try {
    const user = JSON.parse(cachedUserStr);
    if (user.has_password) {
      oauthSecurityStepActive = false;
      return false;
    }
    oauthSecurityStepActive = Boolean(user.provider);
    return oauthSecurityStepActive;
  } catch (_) {
    oauthSecurityStepActive = false;
    return false;
  }
}

function getSteps() {
  if (!formData.userType) return ['role'];
  const baseSteps = ROLE_STEPS[formData.userType] || ['role'];
  if (!shouldShowSecurityStep()) {
    return baseSteps.filter(s => s !== 'security');
  }
  return baseSteps;
}
function getCurrentStepId() { return getSteps()[currentStep] || 'role'; }
function getTotalSteps() { return getSteps().length; }

/* ── User types ── */
const userTypes = [
  {
    id: 'student',
    icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`,
    title: 'Student',
    subtitle: 'Currently enrolled',
    desc: 'Build your portfolio, find OJT placements, and track your academic journey.',
    color: '#005930',
    gradient: 'linear-gradient(135deg, #005930 0%, #1A7A4A 100%)',
    tags: ['OJT Tracking', 'Portfolio', 'Academic'],
  },
  {
    id: 'graduate',
    icon: svg.sparkle,
    title: 'Graduate',
    subtitle: 'Alumni & job seekers',
    desc: 'Discover career opportunities, track your applications, and launch your professional life.',
    color: '#10B981',
    gradient: 'linear-gradient(135deg, #059669 0%, #34D399 100%)',
    tags: ['Job Search', 'Career', 'Applications'],
  },
];

/* ══════════════════════════════════════
   FLOATING PARTICLES BACKGROUND
   ══════════════════════════════════════ */
function createParticles() {
  const existing = document.getElementById('ob-particles');
  if (existing) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'ob-particles';
  canvas.className = 'ob-particles';
  document.body.prepend(canvas);

  const ctx = canvas.getContext('2d');
  let w, h, particles;
  const count = 40;

  function resize() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }

  function init() {
    resize();
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 2.5 + 1,
      dx: (Math.random() - 0.5) * 0.4,
      dy: (Math.random() - 0.5) * 0.4,
      opacity: Math.random() * 0.4 + 0.1,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const color = '0, 89, 48';
    particles.forEach((p, i) => {
      p.x += p.dx; p.y += p.dy;
      if (p.x < 0 || p.x > w) p.dx *= -1;
      if (p.y < 0 || p.y > h) p.dy *= -1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${color}, ${p.opacity})`;
      ctx.fill();
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(${color}, ${0.06 * (1 - dist / 120)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    });
    requestAnimationFrame(draw);
  }

  window.addEventListener('resize', resize);
  init();
  draw();
}

/* ══════════════════════════════════════
   CONFETTI
   ══════════════════════════════════════ */
function launchConfetti() {
  const colors = ['#005930', '#10B981', '#34D399', '#F59E0B', '#1A7A4A', '#22C55E'];
  const container = document.createElement('div');
  container.className = 'ob-confetti';
  document.body.appendChild(container);
  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('div');
    piece.className = 'ob-confetti__piece';
    piece.style.setProperty('--x', `${(Math.random() - 0.5) * 600}px`);
    piece.style.setProperty('--y', `${-Math.random() * 500 - 200}px`);
    piece.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty('--d', `${Math.random() * 0.6 + 0.4}s`);
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = `${Math.random() * 8 + 4}px`;
    piece.style.height = `${Math.random() * 4 + 2}px`;
    container.appendChild(piece);
  }
  setTimeout(() => container.remove(), 3000);
}

function triggerConfetti() {
  launchConfetti();
}

/* ══════════════════════════════════════
   RENDER
   ══════════════════════════════════════ */
const app = document.getElementById('app');

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderTemporaryPasswordFlow(cachedUser) {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  if (!cachedUser) {
    window.location.href = './';
    return;
  }

  const isSupervisor = cachedUser?.role === 'supervisor';
  const isGraduate   = cachedUser?.role === 'graduate' || cachedUser?.role === 'jobseeker';
  const roleTitle    = isSupervisor ? 'OJT Coordinator' : (isGraduate ? 'Alumni' : 'Student');
  const userName     = cachedUser?.name ? escapeHtml(cachedUser.name) : roleTitle;
  const userEmail    = cachedUser?.email ? escapeHtml(cachedUser.email) : '';
  const descriptionText = isSupervisor
    ? 'Your OJT Coordinator account was created with a temporary password. Please create a personal, secure password to continue to your OJT Coordinator dashboard.'
    : (isGraduate
      ? 'Your alumni account was registered by the CIER Admin with a temporary password. Please create a personal, secure password to continue to your career network dashboard.'
      : 'Your student account was created by the CIER Admin with a temporary password. Please create a personal, secure password to continue to your dashboard.');

  app.innerHTML = `
    <div class="ob-page">
      <div class="ob-bg-orb ob-bg-orb--1"></div>
      <div class="ob-bg-orb ob-bg-orb--2"></div>
      <div class="ob-card">

        <!-- ═══ LEFT PANEL ═══ -->
        <aside class="ob-panel">
          <div class="ob-panel__logo">
            <div class="ob-panel__logo-icon">H</div>
            <span class="ob-panel__logo-text">HireMe</span>
          </div>
          <nav class="ob-panel__steps">
            <div class="ob-panel__step ob-panel__step--active">
              <div class="ob-panel__step-dot">
                <span>1</span>
              </div>
              <div class="ob-panel__step-info">
                <div class="ob-panel__step-num">Step 1</div>
                <div class="ob-panel__step-name">Change Password</div>
              </div>
            </div>
            <div class="ob-panel__step ob-panel__step--upcoming">
              <div class="ob-panel__step-dot">
                <span>2</span>
              </div>
              <div class="ob-panel__step-info">
                <div class="ob-panel__step-num">Step 2</div>
                <div class="ob-panel__step-name">Access Dashboard</div>
              </div>
            </div>
          </nav>
          <div class="ob-panel__footer">
            <p><strong>Security Notice:</strong> Your temporary password must be updated before accessing your account.</p>
          </div>
        </aside>

        <!-- ═══ RIGHT MAIN ═══ -->
        <main class="ob-main" style="display: flex; flex-direction: column; justify-content: space-between;">
          <div class="ob-main__topbar">
            <span class="ob-main__step-badge" style="background: rgba(0, 89, 48, 0.10); color: var(--color-primary); border: 1px solid rgba(0, 89, 48, 0.22);">
              Required Security Setup
            </span>
            <button class="ob-theme-toggle" id="theme-toggle" aria-label="Toggle theme">
              ${isDark ? icon('sun', 16) : icon('moon', 16)}
            </button>
          </div>

          <div class="ob-main__body" style="padding-top: 1rem; padding-bottom: 1.5rem;">
            <div class="ob-step-wrapper ob-slide-in-right">
              
              <!-- Title & Header -->
              <div style="margin-bottom: 20px;">
                <div style="display: inline-flex; align-items: center; gap: 8px; color: var(--color-primary); font-weight: 700; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px;">
                  ${icon('lock', 16)} Temporary Password Detected
                </div>
                <h1 style="font-size: 1.5rem; font-weight: 700; color: var(--text-primary); margin-bottom: 6px; display: flex; align-items: center; gap: 8px;">
                  <span>Welcome, ${userName}!</span>
                  <span style="display:inline-flex;align-items:center;color:var(--color-primary);">${icon('hand', 22)}</span>
                </h1>
                <p style="font-size: 0.86rem; color: var(--text-secondary); line-height: 1.5;">
                  ${descriptionText}
                </p>
              </div>

              <!-- Form -->
              <form id="temp-pwd-form" onsubmit="return false;" style="display: flex; flex-direction: column; gap: 16px;">
                
                <!-- Email (Read-only) -->
                <div>
                  <label class="ob-field__label--static">Account Email</label>
                  <div class="ob-field__input-wrap" style="background: var(--bg-secondary); border-color: var(--border-default); cursor: not-allowed; opacity: 0.85;">
                    <span class="ob-field__icon">${icon('mail', 18)}</span>
                    <input type="text" class="ob-field__input" value="${userEmail}" disabled style="color: var(--text-secondary); cursor: not-allowed; padding-top: 14px; padding-bottom: 14px;" />
                  </div>
                </div>

                <!-- New Password -->
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                    <label class="ob-field__label--static" style="margin-bottom: 0;">New Password</label>
                    <span id="pwd-strength-badge" style="font-size: 0.72rem; font-weight: 600; color: var(--text-tertiary);"></span>
                  </div>
                  <div class="ob-field__input-wrap" id="wrap-new-pwd" style="position: relative;">
                    <span class="ob-field__icon">${icon('lock', 18)}</span>
                    <input type="password" id="temp-new-pwd" class="ob-field__input" placeholder="Enter at least 8 characters" autocomplete="new-password" style="padding-top: 14px; padding-bottom: 14px; padding-right: 42px;" />
                    <button type="button" id="toggle-new-pwd" aria-label="Toggle password visibility" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: var(--text-tertiary); display: flex; align-items: center; padding: 4px;">
                      ${icon('eye', 18)}
                    </button>
                  </div>
                </div>

                <!-- Confirm Password -->
                <div>
                  <label class="ob-field__label--static">Confirm New Password</label>
                  <div class="ob-field__input-wrap" id="wrap-confirm-pwd" style="position: relative;">
                    <span class="ob-field__icon">${icon('shield-check', 18)}</span>
                    <input type="password" id="temp-confirm-pwd" class="ob-field__input" placeholder="Repeat your new password" autocomplete="new-password" style="padding-top: 14px; padding-bottom: 14px; padding-right: 42px;" />
                    <button type="button" id="toggle-confirm-pwd" aria-label="Toggle password visibility" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: var(--text-tertiary); display: flex; align-items: center; padding: 4px;">
                      ${icon('eye', 18)}
                    </button>
                  </div>
                  <div id="pwd-match-hint" style="font-size: 0.72rem; color: var(--text-tertiary); margin-top: 4px; min-height: 16px;"></div>
                </div>

                <!-- Error feedback banner -->
                <div id="temp-pwd-error" style="display: none; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px; padding: 10px 14px; color: #DC2626; font-size: 0.8rem; align-items: center; gap: 8px;">
                  <span style="flex-shrink: 0;">${icon('alert-triangle', 16)}</span>
                  <span id="temp-pwd-error-text"></span>
                </div>

                <!-- Submit Button -->
                <button type="submit" id="btn-submit-pwd" class="ob-btn ob-btn--primary ob-btn--full" style="margin-top: 6px;">
                  <span id="btn-submit-lbl">Update Password & Continue</span>
                  <span id="btn-submit-icon" class="ob-btn__icon">${svg.arrowRight}</span>
                </button>

              </form>

            </div>
          </div>

          <div class="ob-main__footer" style="display: flex; justify-content: center; border-top: 1px solid var(--border-default); padding-top: 14px;">
            <button type="button" id="btn-temp-signout" style="background: none; border: none; color: var(--text-tertiary); font-size: 0.8rem; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 6px; transition: color 0.2s ease;">
              Not you? Sign out & return to login
            </button>
          </div>

        </main>

      </div>
    </div>
  `;

  attachTemporaryPasswordEvents(cachedUser);
  createParticles();
}

function attachTemporaryPasswordEvents(cachedUser) {
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('hireme-theme', next);
    renderTemporaryPasswordFlow(cachedUser);
  });

  const newPwdInput = document.getElementById('temp-new-pwd');
  const confirmPwdInput = document.getElementById('temp-confirm-pwd');
  const toggleNewBtn = document.getElementById('toggle-new-pwd');
  const toggleConfirmBtn = document.getElementById('toggle-confirm-pwd');

  toggleNewBtn?.addEventListener('click', () => {
    const isText = newPwdInput.type === 'text';
    newPwdInput.type = isText ? 'password' : 'text';
    toggleNewBtn.innerHTML = isText ? icon('eye', 18) : icon('eye-off', 18);
  });

  toggleConfirmBtn?.addEventListener('click', () => {
    const isText = confirmPwdInput.type === 'text';
    confirmPwdInput.type = isText ? 'password' : 'text';
    toggleConfirmBtn.innerHTML = isText ? icon('eye', 18) : icon('eye-off', 18);
  });

  const matchHint = document.getElementById('pwd-match-hint');
  const strengthBadge = document.getElementById('pwd-strength-badge');
  const errorBox = document.getElementById('temp-pwd-error');
  const errorText = document.getElementById('temp-pwd-error-text');

  function updateMatchStatus() {
    const val1 = newPwdInput?.value || '';
    const val2 = confirmPwdInput?.value || '';

    if (val1.length > 0) {
      if (val1.length < 8) {
        strengthBadge.textContent = 'Too short (min 8 chars)';
        strengthBadge.style.color = '#EF4444';
      } else {
        strengthBadge.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('check', 13)} Length OK</span>`;
        strengthBadge.style.color = '#10B981';
      }
    } else {
      strengthBadge.textContent = '';
    }

    if (!val2) {
      matchHint.textContent = '';
      return;
    }
    if (val1 === val2) {
      matchHint.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('check', 13)} Passwords match</span>`;
      matchHint.style.color = '#10B981';
    } else {
      matchHint.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('x', 13)} Passwords do not match</span>`;
      matchHint.style.color = '#EF4444';
    }
  }

  newPwdInput?.addEventListener('input', updateMatchStatus);
  confirmPwdInput?.addEventListener('input', updateMatchStatus);

  const submitBtn = document.getElementById('btn-submit-pwd');
  const submitLbl = document.getElementById('btn-submit-lbl');
  const submitIcon = document.getElementById('btn-submit-icon');

  async function handleSubmit() {
    const p1 = newPwdInput?.value || '';
    const p2 = confirmPwdInput?.value || '';

    if (errorBox) errorBox.style.display = 'none';

    if (p1.length < 8) {
      if (errorText) errorText.textContent = 'Password must be at least 8 characters long.';
      if (errorBox) errorBox.style.display = 'flex';
      newPwdInput?.focus();
      return;
    }

    if (p1 !== p2) {
      if (errorText) errorText.textContent = 'New passwords do not match. Please verify.';
      if (errorBox) errorBox.style.display = 'flex';
      confirmPwdInput?.focus();
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (submitLbl) submitLbl.textContent = 'Updating password…';
    if (submitIcon) submitIcon.innerHTML = '<span class="ob-btn__spinner"></span>';

    try {
      const token = localStorage.getItem('hireme_token');
      const res = await fetch('/api/auth/change-temporary-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          password: p1,
          password_confirmation: p2,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data.errors?.password?.[0] || data.message || 'Failed to update password.';
        if (errorText) errorText.textContent = msg;
        if (errorBox) errorBox.style.display = 'flex';
        if (submitBtn) submitBtn.disabled = false;
        if (submitLbl) submitLbl.textContent = 'Update Password & Continue';
        if (submitIcon) submitIcon.innerHTML = svg.arrowRight;
        return;
      }

      // Success
      const updatedUser = {
        ...cachedUser,
        ...(data.user || {}),
        must_change_password: false,
      };
      if (data.token) {
        localStorage.setItem('hireme_token', data.token);
      }
      localStorage.setItem('hireme_user', JSON.stringify(updatedUser));

      try {
        launchConfetti();
      } catch (_) {}

      if (submitLbl) submitLbl.textContent = 'Password Updated!';
      if (submitIcon) submitIcon.innerHTML = icon('check', 18);
      if (submitBtn) submitBtn.style.background = 'linear-gradient(135deg, #10B981 0%, #059669 100%)';

      setTimeout(() => {
        const destinations = {
          student:    '/main/',
          graduate:   '/jobseeker/',
          jobseeker:  '/jobseeker/',
          company:    '/company/',
          supervisor: '/supervisors/',
          admin:      '/admin/',
          cier:       '/cier/',
        };
        window.location.href = destinations[updatedUser.role] || '/main/';
      }, 1000);

    } catch (err) {
      console.error('[Onboarding] Error submitting new password:', err);
      if (errorText) errorText.textContent = (err && err.message && !err.message.includes('fetch')) ? err.message : 'Network error. Please verify the backend server is running.';
      if (errorBox) errorBox.style.display = 'flex';
      if (submitBtn) submitBtn.disabled = false;
      if (submitLbl) submitLbl.textContent = 'Update Password & Continue';
      if (submitIcon) submitIcon.innerHTML = svg.arrowRight;
    }
  }

  submitBtn?.addEventListener('click', handleSubmit);
  document.getElementById('temp-pwd-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSubmit();
  });
  newPwdInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmPwdInput?.focus(); } });
  confirmPwdInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleSubmit(); } });

  document.getElementById('btn-temp-signout')?.addEventListener('click', () => {
    localStorage.removeItem('hireme_token');
    localStorage.removeItem('hireme_user');
    sessionStorage.clear();
    window.location.href = './';
  });
}

function render(animate = true) {
  const urlParams = new URLSearchParams(window.location.search);
  const oauthToken = urlParams.get('oauth_token');
  if (oauthToken) {
    localStorage.setItem('hireme_token', oauthToken);
  }

  const cachedUserStr = localStorage.getItem('hireme_user');
  let cachedUser = null;
  try {
    cachedUser = cachedUserStr ? JSON.parse(cachedUserStr) : null;
  } catch (_) {}

  // Hydrate registration data from signup step if available
  const signupStr = sessionStorage.getItem('hireme-signup');
  let signupData = null;
  try {
    signupData = signupStr ? JSON.parse(signupStr) : null;
  } catch (_) {}

  if (signupData) {
    if (signupData.birth_date && !formData.birthDate)   formData.birthDate  = signupData.birth_date;
    if (signupData.middle_name && !formData.middleName) formData.middleName = signupData.middle_name;
    if (signupData.student_id && !formData.studentId)   formData.studentId  = signupData.student_id;
    if (signupData.student_id && !formData.graduateStudentId) formData.graduateStudentId = signupData.student_id;
  }

  if (formData.studentId && !formData.graduateStudentId) {
    formData.graduateStudentId = formData.studentId;
  }

  if (cachedUser && cachedUser.role && !formData.userType) {
    if (cachedUser.role === 'student' || cachedUser.role === 'graduate') {
      formData.userType = cachedUser.role;
    }
  }

  if (oauthToken && !cachedUser) {
    localStorage.setItem('hireme_token', oauthToken);
    fetch('http://localhost:8000/api/auth/me', {
      headers: { 'Authorization': `Bearer ${oauthToken}`, 'Accept': 'application/json' },
    }).then(r => r.json()).then(data => {
      const user = data.data || data.user;
      if (user) {
        localStorage.setItem('hireme_user', JSON.stringify(user));
        if (user.role && !formData.userType && (user.role === 'student' || user.role === 'graduate')) {
          formData.userType = user.role;
        }
        render(false);
      }
    }).catch(() => {});
  }

  const isTemporaryPassword = urlParams.get('mode') === 'temporary-password' || Boolean(cachedUser?.must_change_password);

  if (isTemporaryPassword) {
    renderTemporaryPasswordFlow(cachedUser);
    return;
  }
  const slideClass = animate
    ? (direction > 0 ? 'ob-slide-in-right' : 'ob-slide-in-left')
    : '';
  const steps = getSteps();
  const total = getTotalSteps();
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  app.innerHTML = `
    <div class="ob-page">
      <div class="ob-bg-orb ob-bg-orb--1"></div>
      <div class="ob-bg-orb ob-bg-orb--2"></div>
      <div class="ob-card">

        <!-- ═══ LEFT PANEL ═══ -->
        <aside class="ob-panel">
          <div class="ob-panel__logo">
            <div class="ob-panel__logo-icon">H</div>
            <span class="ob-panel__logo-text">HireMe</span>
          </div>
          <nav class="ob-panel__steps">
            ${steps.map((stepId, i) => {
              const meta  = STEP_META[stepId] || { label: stepId, name: stepId };
              const state = i < currentStep ? 'done' : i === currentStep ? 'active' : 'upcoming';
              return `
                <div class="ob-panel__step ob-panel__step--${state}">
                  <div class="ob-panel__step-dot">
                    ${state === 'done' ? svg.check : `<span>${i + 1}</span>`}
                  </div>
                  <div class="ob-panel__step-info">
                    <div class="ob-panel__step-num">Step ${i + 1}</div>
                    <div class="ob-panel__step-name">${meta.name}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </nav>
          <div class="ob-panel__footer">
            <p>CHMSU HireMe — your career journey starts here.</p>
          </div>
        </aside>

        <!-- ═══ RIGHT MAIN ═══ -->
        <main class="ob-main">
          <div class="ob-main__topbar">
            <span class="ob-main__step-badge">Step ${currentStep + 1} of ${total}</span>
            <button class="ob-theme-toggle" id="theme-toggle" aria-label="Toggle theme">
              ${isDark ? icon('sun', 16) : icon('moon', 16)}
            </button>
          </div>
          <div class="ob-main__body">
            <div class="ob-step-wrapper ${slideClass}" id="step-wrapper">
              ${renderStepContent()}
            </div>
          </div>
          <div class="ob-main__footer">
            ${renderNavButtons(total)}
          </div>
        </main>

      </div>
    </div>
  `;

  attachEvents();
  createParticles();
}

/* ── Step Content Router ── */
function renderStepContent() {
  const stepId = getCurrentStepId();
  switch (stepId) {
    case 'role':          return renderRoleSelect();
    case 'security':      return renderSecurityStep();
    case 'student-info':  return renderStudentInfo();
    case 'graduate-info': return renderGraduateInfo();
    case 'photo':         return renderPhoto();
    default:              return '';
  }
}

/* ═══════════════════════════════════════
   STEP RENDERERS
   ═══════════════════════════════════════ */

/* ── Role Selection ── */
function renderRoleSelect() {
  return `
    <div class="ob-step" data-step="role">
      <div class="ob-step__header">
        <h2 class="ob-step__title ob-reveal">How will you use HireMe?</h2>
        <p class="ob-step__subtitle ob-reveal" style="--delay:.06s">
          Pick your role — this shapes your entire experience.
        </p>
      </div>
      <div class="ob-roles" id="roles-grid">
        ${userTypes.map((role, i) => `
          <button class="ob-role ${formData.userType === role.id ? 'ob-role--selected' : ''}"
            data-role="${role.id}" type="button"
            style="--delay:${0.08 + 0.09 * i}s;--role-color:${role.color};--role-gradient:${role.gradient}">
            <div class="ob-role__glow"></div>
            <div class="ob-role__icon-wrap">
              <div class="ob-role__icon">${role.icon}</div>
            </div>
            <div class="ob-role__body">
              <div class="ob-role__header-row">
                <div class="ob-role__title-group">
                  <h3 class="ob-role__title">${role.title}</h3>
                  <span class="ob-role__subtitle">${role.subtitle}</span>
                </div>
                <div class="ob-role__radio"><div class="ob-role__radio-dot"></div></div>
              </div>
              <p class="ob-role__desc">${role.desc}</p>
              <div class="ob-role__tags">
                ${role.tags.map(t => `<span class="ob-role__tag">${t}</span>`).join('')}
              </div>
            </div>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

/* ── Security Backup Password Step ── */
function renderSecurityStep() {
  const cachedUserStr = localStorage.getItem('hireme_user');
  let cachedUser = null;
  try {
    cachedUser = cachedUserStr ? JSON.parse(cachedUserStr) : null;
  } catch (_) {}

  const providerRaw = cachedUser?.provider || 'google';
  const providerName = providerRaw === 'linkedin' ? 'LinkedIn' : 'Google';
  const userEmail = cachedUser?.email || '';

  return `
    <div class="ob-step" data-step="security">
      <div class="ob-step__header">
        <div style="display: inline-flex; align-items: center; gap: 8px; color: var(--color-primary); font-weight: 700; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px;">
          ${icon('lock', 16)} Optional Account Security
        </div>
        <h2 class="ob-step__title ob-reveal">Create a Backup Password</h2>
        <p class="ob-step__subtitle ob-reveal" style="--delay:.06s">
          You signed in via <strong>${escapeHtml(providerName)}</strong> (${escapeHtml(userEmail)}). Set a password now to allow direct email and password sign-in from any device.
        </p>
      </div>

      <div style="max-width: 500px; margin-top: 10px;">
        <form id="sec-pwd-form" onsubmit="return false;" style="display: flex; flex-direction: column; gap: 16px;">

          <!-- Email (Read-only) -->
          <div>
            <label class="ob-field__label--static">Account Email</label>
            <div class="ob-field__input-wrap" style="background: var(--bg-secondary); border-color: var(--border-light); cursor: not-allowed; opacity: 0.85;">
              <span class="ob-field__icon">${icon('mail', 18)}</span>
              <input type="text" class="ob-field__input" value="${escapeHtml(userEmail)}" disabled style="color: var(--text-secondary); cursor: not-allowed; padding-top: 14px; padding-bottom: 14px;" />
            </div>
          </div>

          <!-- New Password -->
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <label class="ob-field__label--static" style="margin-bottom: 0;">Create Password</label>
              <span id="sec-strength-badge" style="font-size: 0.72rem; font-weight: 600; color: var(--text-tertiary);"></span>
            </div>
            <div class="ob-field__input-wrap" id="wrap-sec-pwd" style="position: relative;">
              <span class="ob-field__icon">${icon('lock', 18)}</span>
              <input type="password" id="sec-password" class="ob-field__input" placeholder="Enter at least 8 characters" autocomplete="new-password" style="padding-top: 14px; padding-bottom: 14px; padding-right: 42px;" />
              <button type="button" id="toggle-sec-pwd" aria-label="Toggle password visibility" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: var(--text-tertiary); display: flex; align-items: center; padding: 4px;">
                ${icon('eye', 18)}
              </button>
            </div>
          </div>

          <!-- Confirm Password -->
          <div>
            <label class="ob-field__label--static">Confirm Password</label>
            <div class="ob-field__input-wrap" id="wrap-sec-confirm-pwd" style="position: relative;">
              <span class="ob-field__icon">${icon('shield-check', 18)}</span>
              <input type="password" id="sec-password-confirm" class="ob-field__input" placeholder="Repeat your password" autocomplete="new-password" style="padding-top: 14px; padding-bottom: 14px; padding-right: 42px;" />
              <button type="button" id="toggle-sec-confirm-pwd" aria-label="Toggle password visibility" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: var(--text-tertiary); display: flex; align-items: center; padding: 4px;">
                ${icon('eye', 18)}
              </button>
            </div>
            <div id="sec-match-hint" style="font-size: 0.72rem; color: var(--text-tertiary); margin-top: 4px; min-height: 16px;"></div>
          </div>

          <!-- Error Box -->
          <div id="sec-pwd-error" style="display: none; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px; padding: 10px 14px; color: #DC2626; font-size: 0.8rem; align-items: center; gap: 8px;">
            <span style="flex-shrink: 0;">${icon('alert-triangle', 16)}</span>
            <span id="sec-pwd-error-text"></span>
          </div>

          <!-- Helpful note -->
          <div style="display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; background: rgba(0, 89, 48, 0.06); border: 1px solid rgba(0, 89, 48, 0.15); border-radius: 10px; font-size: 0.82rem; color: var(--text-secondary); line-height: 1.45;">
            <span style="color: var(--color-primary); flex-shrink: 0; margin-top: 2px;">${icon('info', 16)}</span>
            <span>This step is optional. You can always sign in directly with your ${escapeHtml(providerName)} account, or skip this now and set a password later in your settings.</span>
          </div>

        </form>
      </div>
    </div>
  `;
}

/* ── Student Academic Info ── */
function renderStudentInfo() {
  return `
    <div class="ob-step" data-step="student-info">
      <div class="ob-step__header">
        <h2 class="ob-step__title ob-reveal">Your Academic Profile</h2>
        <p class="ob-step__subtitle ob-reveal" style="--delay:.06s">Tell us about your current studies at CHMSU.</p>
      </div>
      <div class="ob-form ob-form--grid">

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.10s">
          <div class="ob-field__input-wrap ob-field__input-wrap--accent">
            <span class="ob-field__icon">${icon('briefcase', 16)}</span>
            <input class="ob-field__input" type="text" id="school" value="Carlos Hilado Memorial State University" readonly />
            <label class="ob-field__label ob-field__label--float" for="school">School / University</label>
            <span class="ob-field__badge">Fixed</span>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.14s">
          <div class="ob-picker">
            <span class="ob-picker__label">Campus</span>
            <div class="ob-picker__grid ob-picker__grid--2">
              ${['Talisay Campus','Binalbagan Campus','Alijis Campus','Fortune Towne Campus'].map(c => `
                <button type="button" class="ob-picker__opt ${(formData.campus || 'Alijis Campus') === c ? 'ob-picker__opt--on' : ''}" data-pick="campus" data-val="${c}">
                  <span class="ob-picker__opt-check">${svg.check}</span>
                  <span class="ob-picker__opt-text">${c}</span>
                </button>`).join('')}
            </div>
            <input type="hidden" id="campus" value="${formData.campus || 'Alijis Campus'}">
          </div>
        </div>

        <div class="ob-field ob-reveal" style="--delay:.18s">
          <div class="ob-field__input-wrap ob-field__input-wrap--accent">
            <span class="ob-field__icon">${icon('award', 16)}</span>
            <input class="ob-field__input" type="text" id="year-level" value="4th Year" readonly />
            <label class="ob-field__label ob-field__label--float" for="year-level">Year Level</label>
            <span class="ob-field__badge">Fixed</span>
          </div>
        </div>

        <div class="ob-field ob-reveal" style="--delay:.22s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('hash', 16)}</span>
            <input class="ob-field__input" type="text" id="section" maxlength="1" style="text-transform:uppercase; font-weight:700;" placeholder=" " value="${formData.section}" />
            <label class="ob-field__label" for="section">Section (e.g. A or B)</label>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.26s">
          <div class="ob-field__input-wrap ob-field__select-wrap">
            <span class="ob-field__icon">${icon('briefcase', 16)}</span>
            <select class="ob-field__input ob-field__select" id="program">
              <optgroup label="College of Computer Studies (CCS)">
                <option value="Bachelor of Science in Information Technology" ${formData.program === 'Bachelor of Science in Information Technology' ? 'selected' : ''}>Bachelor of Science in Information Technology</option>
                <option value="Bachelor of Science in Information Systems" ${formData.program === 'Bachelor of Science in Information Systems' ? 'selected' : ''}>Bachelor of Science in Information Systems</option>
              </optgroup>
              <optgroup label="College of Engineering">
                <option value="Bachelor of Science in Computer Engineering" ${formData.program === 'Bachelor of Science in Computer Engineering' ? 'selected' : ''}>Bachelor of Science in Computer Engineering</option>
                <option value="Bachelor of Science in Electronics Engineering" ${formData.program === 'Bachelor of Science in Electronics Engineering' ? 'selected' : ''}>Bachelor of Science in Electronics Engineering</option>
              </optgroup>
              <optgroup label="College of Industrial Technology (CIT)">
                <option value="Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Automotive Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Automotive Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Automotive Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Computer Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Computer Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Computer Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Electrical Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Electrical Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Electrical Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Electronics Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Electronics Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Electronics Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Food Trades Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Food Trades Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Food Trades Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Mechanical Technology" ${formData.program === 'Bachelor of Science in Industrial Technology - Major in Mechanical Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Mechanical Technology</option>
              </optgroup>
              <optgroup label="College of Education / Technical-Vocational Programs">
                <option value="Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology" ${formData.program === 'Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology' ? 'selected' : ''}>Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology</option>
                <option value="Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology" ${formData.program === 'Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology' ? 'selected' : ''}>Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology</option>
              </optgroup>
            </select>
            <label class="ob-field__label ob-field__label--select" for="program">Program / Degree Course <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.30s">
          <div class="ob-field__input-wrap ob-field__input-wrap--accent">
            <span class="ob-field__icon">${icon('target', 16)}</span>
            <input class="ob-field__input" type="text" id="batch" placeholder=" " value="${formData.batch}" />
            <label class="ob-field__label" for="batch">School Year (Batch)</label>
            <span class="ob-field__badge">Auto-filled</span>
          </div>
        </div>

        ${!formData.birthDate ? `
        <div class="ob-field ob-reveal" style="--delay:.34s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('calendar', 16)}</span>
            <input class="ob-field__input" type="date" id="birth-date" value="${formData.birthDate || ''}" />
            <label class="ob-field__label ob-field__label--float" for="birth-date">Birthdate <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
        </div>

        <div class="ob-field ob-reveal" style="--delay:.36s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('user', 16)}</span>
            <input class="ob-field__input" type="text" id="middle-name" maxlength="30" placeholder=" " value="${formData.middleName || ''}" />
            <label class="ob-field__label" for="middle-name">Middle Initial / Name</label>
          </div>
        </div>
        ` : `
        <input type="hidden" id="birth-date" value="${formData.birthDate || ''}" />
        <input type="hidden" id="middle-name" value="${formData.middleName || ''}" />
        `}

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.38s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('hash', 16)}</span>
            <input class="ob-field__input" type="text" id="student-id" placeholder=" " value="${formData.studentId}" style="text-transform:uppercase; letter-spacing:1px; font-weight:700;" />
            <label class="ob-field__label" for="student-id">Student ID <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
          <div id="student-id-helper" style="font-size:0.75rem; color:#6b7280; margin-top:5px; padding-left:4px;">
            ${formData.studentId ? `
              <span style="color:#10b981; font-weight:600; display:inline-flex; align-items:center; gap:5px;">${icon('check', 14)} Auto-generated from your signup birthdate (<code>${formData.studentId}</code>)</span>
              <span style="color:#9ca3af; font-size:0.7rem; display:block; margin-top:2px;">Editable if your physical CHMSU school ID card ends in a different number.</span>
            ` : `
              <span style="display:inline-flex; align-items:center; gap:5px;"><span style="color:var(--color-primary); display:inline-flex;">${icon('lightbulb', 14)}</span> <em>Enter your birthdate above to auto-generate your CHMSU Student ID.</em></span>
            `}
          </div>
        </div>

      </div>
    </div>
  `;
}

/* ── Graduate Profile ── */
function renderGraduateInfo() {
  const empOptions = [
    { id: 'looking',    label: 'Looking for Work',     icon: icon('search', 18) },
    { id: 'employed',   label: 'Employed',             icon: icon('briefcase', 18) },
    { id: 'freelance',  label: 'Freelancing',          icon: icon('laptop', 18) },
    { id: 'studying',   label: 'Continuing Studies',   icon: icon('book-open', 18) },
  ];
  const years = Array.from({ length: 12 }, (_, i) => {
    const start = CURRENT_YEAR - i;
    return { value: `${start}-${start + 1}`, label: `${start} - ${start + 1}` };
  });
  const defaultBatch = `${CURRENT_YEAR - 1}-${CURRENT_YEAR}`;
  const currentBatchVal = formData.graduateYearGraduated || defaultBatch;

  return `
    <div class="ob-step" data-step="graduate-info">
      <div class="ob-step__header">
        <h2 class="ob-step__title ob-reveal">Your Graduate Profile</h2>
        <p class="ob-step__subtitle ob-reveal" style="--delay:.06s">Help us personalise your career and job-matching experience.</p>
      </div>
      <div class="ob-form ob-form--grid">

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.10s">
          <div class="ob-field__input-wrap ob-field__input-wrap--accent">
            <span class="ob-field__icon">${icon('briefcase', 16)}</span>
            <input class="ob-field__input" type="text" id="graduate-school" value="Carlos Hilado Memorial State University" readonly />
            <label class="ob-field__label ob-field__label--float" for="graduate-school">School / University</label>
            <span class="ob-field__badge">Fixed</span>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.14s">
          <div class="ob-picker">
            <span class="ob-picker__label">Campus</span>
            <div class="ob-picker__grid ob-picker__grid--2">
              ${['Talisay Campus','Binalbagan Campus','Alijis Campus','Fortune Towne Campus'].map(c => `
                <button type="button" class="ob-picker__opt ${(formData.graduateCampus || 'Alijis Campus') === c ? 'ob-picker__opt--on' : ''}" data-pick="graduate-campus" data-val="${c}">
                  <span class="ob-picker__opt-check">${svg.check}</span>
                  <span class="ob-picker__opt-text">${c}</span>
                </button>`).join('')}
            </div>
            <input type="hidden" id="graduate-campus" value="${formData.graduateCampus || 'Alijis Campus'}">
          </div>
        </div>

        <div class="ob-field ob-reveal" style="--delay:.18s">
          <div class="ob-field__input-wrap ob-field__select-wrap">
            <span class="ob-field__icon">${icon('target', 16)}</span>
            <select class="ob-field__input ob-field__select" id="graduate-year">
              ${years.map(y => `<option value="${y.value}" ${currentBatchVal === y.value ? 'selected' : ''}>${y.label}</option>`).join('')}
            </select>
            <label class="ob-field__label ob-field__label--select" for="graduate-year">Year Graduated (Batch) <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
        </div>

        <div class="ob-field ob-reveal" style="--delay:.22s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('hash', 16)}</span>
            <input class="ob-field__input" type="text" id="graduate-section" maxlength="1" style="text-transform:uppercase; font-weight:700;" placeholder=" " value="${formData.graduateSection || ''}" />
            <label class="ob-field__label" for="graduate-section">Section (e.g. A or B)</label>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.24s">
          <div class="ob-field__input-wrap">
            <span class="ob-field__icon">${icon('award', 16)}</span>
            <input class="ob-field__input" type="text" id="graduate-student-id" maxlength="25" style="text-transform:uppercase; font-weight:700; letter-spacing:0.04em;" placeholder=" " value="${formData.graduateStudentId || formData.studentId || ''}" />
            <label class="ob-field__label" for="graduate-student-id">CHMSU Student ID Number <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
          <div id="graduate-student-id-helper" style="font-size:0.75rem; color:#6b7280; margin-top:5px; padding-left:4px;">
            ${(formData.graduateStudentId || formData.studentId) ? `
              <span style="color:#10b981; font-weight:600; display:inline-flex; align-items:center; gap:5px;">${icon('check', 14)} Auto-filled from your signup birthdate (<code>${formData.graduateStudentId || formData.studentId}</code>)</span>
              <span style="color:#9ca3af; font-size:0.7rem; display:block; margin-top:2px;">Editable if your official diploma, TOR, or physical card differs (e.g. 2021-00123).</span>
            ` : `
              <span style="color:#6b7280;">Required for registrar archive verification (e.g. AGM05120400 or 2021-00123).</span>
            `}
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.26s">
          <div class="ob-field__input-wrap ob-field__select-wrap">
            <span class="ob-field__icon">${icon('briefcase', 16)}</span>
            <select class="ob-field__input ob-field__select" id="graduate-course">
              <optgroup label="College of Computer Studies (CCS)">
                <option value="Bachelor of Science in Information Technology" ${(formData.graduateCourse || 'Bachelor of Science in Information Technology') === 'Bachelor of Science in Information Technology' ? 'selected' : ''}>Bachelor of Science in Information Technology</option>
                <option value="Bachelor of Science in Information Systems" ${formData.graduateCourse === 'Bachelor of Science in Information Systems' ? 'selected' : ''}>Bachelor of Science in Information Systems</option>
              </optgroup>
              <optgroup label="College of Engineering">
                <option value="Bachelor of Science in Computer Engineering" ${formData.graduateCourse === 'Bachelor of Science in Computer Engineering' ? 'selected' : ''}>Bachelor of Science in Computer Engineering</option>
                <option value="Bachelor of Science in Electronics Engineering" ${formData.graduateCourse === 'Bachelor of Science in Electronics Engineering' ? 'selected' : ''}>Bachelor of Science in Electronics Engineering</option>
              </optgroup>
              <optgroup label="College of Industrial Technology (CIT)">
                <option value="Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Architectural Drafting Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Automotive Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Automotive Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Automotive Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Computer Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Computer Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Computer Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Electrical Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Electrical Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Electrical Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Electronics Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Electronics Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Electronics Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Food Trades Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Food Trades Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Food Trades Technology</option>
                <option value="Bachelor of Science in Industrial Technology - Major in Mechanical Technology" ${formData.graduateCourse === 'Bachelor of Science in Industrial Technology - Major in Mechanical Technology' ? 'selected' : ''}>Bachelor of Science in Industrial Technology - Major in Mechanical Technology</option>
              </optgroup>
              <optgroup label="College of Education / Technical-Vocational Programs">
                <option value="Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology" ${formData.graduateCourse === 'Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology' ? 'selected' : ''}>Bachelor of Technical Vocational Teacher Education - Major in Electrical Technology</option>
                <option value="Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology" ${formData.graduateCourse === 'Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology' ? 'selected' : ''}>Bachelor of Technical Vocational Teacher Education - Major in Electronics Technology</option>
              </optgroup>
            </select>
            <label class="ob-field__label ob-field__label--select" for="graduate-course">Program / Degree Course <span style="color:#ef4444;font-weight:700;">*</span></label>
          </div>
        </div>

        <div class="ob-field ob-field--full ob-reveal" style="--delay:.30s">
          <span class="ob-field__section-label">Current Employment Status</span>
          <div class="ob-emp-grid" id="emp-grid">
            ${empOptions.map((opt, i) => `
              <button class="ob-emp-btn ${(formData.graduateEmploymentStatus || 'looking') === opt.id ? 'ob-emp-btn--active' : ''}"
                data-emp="${opt.id}" type="button" style="--delay:${0.04 * i}s">
                <span class="ob-emp-btn__emoji">${opt.icon}</span>
                <span class="ob-emp-btn__label">${opt.label}</span>
                <span class="ob-emp-btn__tick">${svg.check}</span>
              </button>
            `).join('')}
          </div>
        </div>

      </div>
    </div>
  `;
}

/* ── Photo Upload ── */
function renderPhoto() {
  return `
    <div class="ob-step" data-step="photo">
      <div class="ob-step__header">
        <h2 class="ob-step__title ob-reveal">Add a profile photo</h2>
        <p class="ob-step__subtitle ob-reveal" style="--delay:.06s">A photo helps others recognise you — you can skip this for now.</p>
      </div>
      <div class="ob-avatar ob-reveal" style="--delay:.2s">
        <div class="ob-avatar__ring" id="avatar-preview">
          <div class="ob-avatar__inner">
            ${formData.avatar
              ? `<img src="${formData.avatar}" alt="Avatar" />`
              : `<span class="ob-avatar__placeholder">${svg.camera}</span>`}
          </div>
          <svg class="ob-avatar__orbit" viewBox="0 0 140 140">
            <circle cx="70" cy="70" r="66" fill="none" stroke="url(#orbit-grad)" stroke-width="2" stroke-dasharray="6 8" />
            <defs>
              <linearGradient id="orbit-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--color-primary)" />
                <stop offset="100%" stop-color="var(--color-primary-light)" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <input type="file" id="avatar-input" accept="image/*" hidden />
        <button class="ob-avatar__btn" id="avatar-btn" type="button">
          ${svg.camera} ${formData.avatar ? 'Change Photo' : 'Upload Photo'}
        </button>
        <span class="ob-avatar__hint">Optional — you can always add one later</span>
      </div>
    </div>
  `;
}

/* ═══════ NAV BUTTONS ═══════ */
function renderNavButtons(total) {
  const isFirst = currentStep === 0;
  const isLast  = currentStep === total - 1;
  const isSecurity = getCurrentStepId() === 'security';

  return `
    <div class="ob-nav">
      ${!isFirst
        ? `<button class="ob-nav__btn ob-nav__btn--back" id="prev-btn" type="button">${svg.arrowLeft}<span>Back</span></button>`
        : `<div></div>`}
      <div style="display:flex; align-items:center; gap:12px;">
        ${isSecurity
          ? `<button class="ob-nav__btn ob-nav__btn--back" id="skip-pwd-btn" type="button" style="border:none;background:transparent;text-decoration:underline;cursor:pointer;font-size:0.86rem;padding:8px 12px;color:var(--text-tertiary);"><span>Skip for now</span></button>`
          : ''}
        <button class="ob-nav__btn ob-nav__btn--next" id="next-btn" type="button">
          <span>${isSecurity ? 'Save Password & Continue' : (isLast ? 'Complete Setup' : 'Continue')}</span>
          ${isLast ? svg.check : svg.arrowRight}
        </button>
      </div>
    </div>
  `;
}

/* ══════════════════════════════════════
   EVENTS
   ══════════════════════════════════════ */
function attachEvents() {
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('hireme-theme', next);
    render(false);
  });

  document.getElementById('next-btn')?.addEventListener('click', handleNext);
  document.getElementById('prev-btn')?.addEventListener('click', handlePrev);
  document.addEventListener('keydown', handleKeyboard);

  const stepId = getCurrentStepId();
  switch (stepId) {
    case 'role':          attachRoleEvents(); break;
    case 'security':      attachSecurityEvents(); break;
    case 'student-info':  attachPickerEvents(); break;
    case 'graduate-info': attachGraduateEvents(); break;
    case 'photo':         attachPhotoEvents(); break;
  }

  requestAnimationFrame(triggerReveals);
}

function triggerReveals() {
  document.querySelectorAll('.ob-reveal').forEach(el => el.classList.add('ob-reveal--visible'));
}

function handleKeyboard(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    if (document.activeElement?.tagName === 'TEXTAREA') return;
    handleNext();
  }
}

async function handleNext() {
  document.removeEventListener('keydown', handleKeyboard);
  saveStepData();
  const stepId = getCurrentStepId();
  const total  = getTotalSteps();

  if (stepId === 'student-info') {
    const sId = (document.getElementById('student-id')?.value || formData.studentId || '').trim();
    if (!sId) {
      const wrap = document.getElementById('student-id')?.closest('.ob-field__input-wrap');
      wrap?.classList.add('ob-field__input-wrap--error');
      wrap?.style.setProperty('border-color', '#ef4444');
      alert('Student ID is required. Please enter your valid CHMSU Student ID to proceed.');
      document.getElementById('student-id')?.focus();
      return;
    }
  }

  if (stepId === 'graduate-info') {
    const sId = (document.getElementById('graduate-student-id')?.value || formData.graduateStudentId || '').trim();
    if (!sId || sId.length < 5) {
      const wrap = document.getElementById('graduate-student-id')?.closest('.ob-field__input-wrap');
      wrap?.classList.add('ob-field__input-wrap--error');
      wrap?.style.setProperty('border-color', '#ef4444');
      alert('CHMSU Student ID Number is required for graduate verification (minimum 5 alphanumeric characters). Example: AGM05120400 or 2021-00123.');
      document.getElementById('graduate-student-id')?.focus();
      return;
    }
  }

  if (stepId === 'security') {
    const pwdInput = document.getElementById('sec-password');
    const confirmInput = document.getElementById('sec-password-confirm');
    const p1 = (pwdInput?.value || '').trim();
    const p2 = (confirmInput?.value || '').trim();
    const errorBox = document.getElementById('sec-pwd-error');
    const errorText = document.getElementById('sec-pwd-error-text');

    if (!p1 && !p2) {
      if (errorBox && errorText) {
        errorText.textContent = 'Please enter a password (min 8 chars) or click "Skip for now" to continue.';
        errorBox.style.display = 'flex';
      }
      pwdInput?.focus();
      return;
    }

    if (p1.length < 8) {
      if (errorBox && errorText) {
        errorText.textContent = 'Password must be at least 8 characters long.';
        errorBox.style.display = 'flex';
      }
      pwdInput?.focus();
      return;
    }

    if (p1 !== p2) {
      if (errorBox && errorText) {
        errorText.textContent = 'Passwords do not match. Please verify both fields.';
        errorBox.style.display = 'flex';
      }
      confirmInput?.focus();
      return;
    }

    const nextBtn = document.getElementById('next-btn');
    if (nextBtn) {
      nextBtn.disabled = true;
      nextBtn.querySelector('span').textContent = 'Saving password…';
    }

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const token = localStorage.getItem('hireme_token') || urlParams.get('oauth_token');
      if (token && !localStorage.getItem('hireme_token')) {
        localStorage.setItem('hireme_token', token);
      }
      const res = await fetch('http://localhost:8000/api/auth/set-backup-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          password: p1,
          password_confirmation: p2,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = Object.values(data.errors || {})[0]?.[0] || data.message || 'Failed to save password.';
        if (errorBox && errorText) {
          errorText.textContent = msg;
          errorBox.style.display = 'flex';
        }
        if (nextBtn) {
          nextBtn.disabled = false;
          nextBtn.querySelector('span').textContent = 'Save Password & Continue';
        }
        return;
      }

      if (data.user) {
        localStorage.setItem('hireme_user', JSON.stringify(data.user));
      } else {
        const uStr = localStorage.getItem('hireme_user');
        if (uStr) {
          const u = JSON.parse(uStr);
          u.has_password = true;
          localStorage.setItem('hireme_user', JSON.stringify(u));
        }
      }

      direction = 1;
      currentStep++;
      render();
      return;
    } catch (err) {
      if (errorBox && errorText) {
        errorText.textContent = 'Could not connect to server. You can retry or click "Skip for now".';
        errorBox.style.display = 'flex';
      }
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.querySelector('span').textContent = 'Save Password & Continue';
      }
      return;
    }
  }

  if (stepId === 'role' && !formData.userType) {
    const grid = document.getElementById('roles-grid');
    grid?.classList.add('ob-roles--shake');
    setTimeout(() => grid?.classList.remove('ob-roles--shake'), 600);
    return;
  }

  if (currentStep < total - 1) {
    direction = 1;
    currentStep++;
    render();
  } else {
    // Complete onboarding — register via API if coming from sign-up
    const signup = sessionStorage.getItem('hireme-signup');

    if (signup) {
      await completeRegistration(JSON.parse(signup));
    } else if (localStorage.getItem('hireme_user')) {
      await completeOAuthOnboarding();
    } else {
      // Already logged in — just save locally (fallback)
      finishLocally();
    }
  }
}

async function completeRegistration(credentials) {
  const nextBtn = document.getElementById('next-btn');
  if (nextBtn) { nextBtn.disabled = true; nextBtn.querySelector('span').textContent = 'Creating account…'; }

  try {
    // 1. Register
    const regRes = await fetch('http://localhost:8000/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        name:           credentials.name,
        first_name:     credentials.first_name || undefined,
        last_name:      credentials.last_name || undefined,
        middle_initial: credentials.middle_name || undefined,
        email:          credentials.email,
        password:       credentials.password,
        role:           formData.userType,
        terms_accepted: credentials.terms_accepted ?? true,
      }),
    });
    const regData = await regRes.json();

    if (!regRes.ok) {
      const msg = Object.values(regData.errors || {})[0]?.[0] || regData.message || 'Registration failed.';
      alert(msg);
      if (nextBtn) { nextBtn.disabled = false; nextBtn.querySelector('span').textContent = 'Complete Setup'; }
      return;
    }

    const token = regData.token;
    if (token) {
      localStorage.setItem('hireme_token', token);
    }
    localStorage.setItem('hireme_user', JSON.stringify(regData.user));
    sessionStorage.removeItem('hireme-signup');

    // 2. Post onboarding profile data
    const profilePayload = buildProfilePayload();
    const onbRes = await fetch('http://localhost:8000/api/auth/onboarding', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(profilePayload),
    });
    const onbData = await onbRes.json();

    if (!onbRes.ok) {
      const msg = Object.values(onbData.errors || {})[0]?.[0] || onbData.message || 'Onboarding failed.';
      alert(msg);
      if (nextBtn) { nextBtn.disabled = false; nextBtn.querySelector('span').textContent = 'Complete Setup'; }
      return;
    }

    if (onbData.pending_approval) {
      localStorage.removeItem('hireme_token');
      localStorage.removeItem('hireme_user');
      sessionStorage.removeItem('hireme-signup');
      showPendingApprovalModal({
        name: credentials.name,
        studentId: formData.userType === 'graduate' ? formData.graduateStudentId : formData.studentId,
        program: formData.userType === 'graduate' ? formData.graduateCourse : formData.program,
        email: credentials.email,
        userType: formData.userType,
      });
      return;
    }

    finishLocally();
  } catch {
    alert('Could not connect to server. Is the backend running on port 8000?');
    if (nextBtn) { nextBtn.disabled = false; nextBtn.querySelector('span').textContent = 'Complete Setup'; }
  }
}

async function completeOAuthOnboarding() {
  const nextBtn = document.getElementById('next-btn');
  if (nextBtn) { nextBtn.disabled = true; nextBtn.querySelector('span').textContent = 'Saving profile…'; }

  const urlParams = new URLSearchParams(window.location.search);
  const token = localStorage.getItem('hireme_token') || urlParams.get('oauth_token');
  if (token && !localStorage.getItem('hireme_token')) {
    localStorage.setItem('hireme_token', token);
  }
  const cachedUserStr = localStorage.getItem('hireme_user');
  let cachedUser = null;
  try {
    cachedUser = cachedUserStr ? JSON.parse(cachedUserStr) : null;
  } catch (_) {}

  try {
    const profilePayload = buildProfilePayload();
    const onbRes = await fetch('http://localhost:8000/api/auth/onboarding', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(profilePayload),
    });
    const onbData = await onbRes.json();

    if (!onbRes.ok) {
      const msg = Object.values(onbData.errors || {})[0]?.[0] || onbData.message || 'Profile setup failed.';
      alert(msg);
      if (nextBtn) { nextBtn.disabled = false; nextBtn.querySelector('span').textContent = 'Complete Setup'; }
      return;
    }

    if (onbData.pending_approval) {
      localStorage.removeItem('hireme_token');
      localStorage.removeItem('hireme_user');
      showPendingApprovalModal({
        name: cachedUser?.name || (formData.userType === 'graduate' ? 'Alumnus' : 'Student'),
        studentId: formData.userType === 'graduate' ? formData.graduateStudentId : formData.studentId,
        program: formData.userType === 'graduate' ? formData.graduateCourse : formData.program,
        email: cachedUser?.email || '',
        userType: formData.userType,
      });
      return;
    }

    if (onbData.token) {
      localStorage.setItem('hireme_token', onbData.token);
    }
    if (onbData.user) {
      localStorage.setItem('hireme_user', JSON.stringify(onbData.user));
    }

    finishLocally();
  } catch {
    alert('Could not connect to server to complete profile.');
    if (nextBtn) { nextBtn.disabled = false; nextBtn.querySelector('span').textContent = 'Complete Setup'; }
  }
}

function buildProfilePayload() {
  const role = formData.userType;
  if (role === 'student') {
    return {
      school:     formData.school,
      campus:     formData.campus,
      program:    formData.program,
      year_level: formData.yearLevel,
      section:    formData.section,
      batch:      formData.batch,
      birth_date: formData.birthDate,
      student_id: formData.studentId,
    };
  }
  if (role === 'graduate') {
    return {
      student_id:        formData.graduateStudentId,
      year_graduated:    formData.graduateYearGraduated,
      campus:            formData.graduateCampus,
      course:            formData.graduateCourse,
      section:           formData.graduateSection,
      employment_status: formData.graduateEmploymentStatus,
    };
  }
  return {};
}

function finishLocally() {
  localStorage.setItem('hireme-onboarding', JSON.stringify({ userType: formData.userType, completedAt: new Date().toISOString() }));
  localStorage.setItem('hireme-user-type', formData.userType);
  launchConfetti();
  const destinations = {
    student:  '/main/',
    graduate: '/jobseeker/',
  };
  const dest = destinations[formData.userType] || '/main/';
  setTimeout(() => { window.location.href = dest; }, 1800);
}



function handlePrev() {
  document.removeEventListener('keydown', handleKeyboard);
  if (currentStep > 0) {
    direction = -1;
    currentStep--;
    render();
  }
}

function saveStepData() {
  const stepId = getCurrentStepId();

  if (stepId === 'student-info') {
    formData.school     = 'Carlos Hilado Memorial State University';
    formData.campus     = document.getElementById('campus')?.value || formData.campus || 'Alijis Campus';
    formData.yearLevel  = '4th Year';
    formData.program    = document.getElementById('program')?.value || formData.program || 'Bachelor of Science in Information Technology';
    const rawSec        = document.getElementById('section')?.value || '';
    formData.section    = rawSec.trim().toUpperCase().slice(-1);
    formData.batch      = document.getElementById('batch')?.value || AUTO_BATCH;
    formData.birthDate  = document.getElementById('birth-date')?.value || formData.birthDate || '';
    formData.middleName = document.getElementById('middle-name')?.value || formData.middleName || '';
    formData.studentId  = (document.getElementById('student-id')?.value || formData.studentId || '').trim().toUpperCase();
  } else if (stepId === 'graduate-info') {
    formData.school                = 'Carlos Hilado Memorial State University';
    formData.graduateCampus        = document.getElementById('graduate-campus')?.value || formData.graduateCampus || 'Alijis Campus';
    formData.graduateCourse        = document.getElementById('graduate-course')?.value || formData.graduateCourse || 'Bachelor of Science in Information Technology';
    const rawGradSec               = document.getElementById('graduate-section')?.value || '';
    formData.graduateSection       = rawGradSec.trim().toUpperCase().slice(-1);
    formData.graduateStudentId     = (document.getElementById('graduate-student-id')?.value || formData.graduateStudentId || '').trim().toUpperCase();
    formData.graduateYearGraduated = document.getElementById('graduate-year')?.value || formData.graduateYearGraduated || `${CURRENT_YEAR - 1}-${CURRENT_YEAR}`;
    formData.graduateEmploymentStatus = formData.graduateEmploymentStatus || 'looking';
  }
}

/* ── Role event attachment ── */
function attachRoleEvents() {
  document.querySelectorAll('.ob-role').forEach(btn => {
    btn.addEventListener('click', () => {
      formData.userType = btn.dataset.role;
      document.querySelectorAll('.ob-role').forEach(b => b.classList.remove('ob-role--selected'));
      btn.classList.add('ob-role--selected');
    });
  });
}

/* ── Generic form field focus events ── */
function attachFormFieldEvents() {
  document.querySelectorAll('.ob-field__input-wrap').forEach(wrap => {
    const input = wrap.querySelector('.ob-field__input');
    if (!input) return;
    input.addEventListener('focus', () => wrap.classList.add('ob-field--focused'));
    input.addEventListener('blur',  () => wrap.classList.remove('ob-field--focused'));
    if (document.activeElement === input) wrap.classList.add('ob-field--focused');
  });
}

/* ── Option picker events ── */
function attachPickerEvents() {
  attachFormFieldEvents();

  // Program selection change
  const progSelect = document.getElementById('program');
  if (progSelect) {
    progSelect.addEventListener('change', (e) => {
      formData.program = e.target.value;
    });
  }

  // Section input constraint (single uppercase letter)
  const secInput = document.getElementById('section');
  if (secInput) {
    secInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/[^a-zA-Z]/g, '');
      if (val.length > 1) val = val.slice(-1);
      e.target.value = val.toUpperCase();
      formData.section = e.target.value;
    });
  }

  const gradSecInput = document.getElementById('graduate-section');
  if (gradSecInput) {
    gradSecInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/[^a-zA-Z]/g, '');
      if (val.length > 1) val = val.slice(-1);
      e.target.value = val.toUpperCase();
      formData.graduateSection = e.target.value;
    });
  }

  // Live CHMSU Student ID Generator from Birthdate & Middle Initial
  const birthInput = document.getElementById('birth-date');
  const midInput   = document.getElementById('middle-name');
  const sIdInput   = document.getElementById('student-id');
  const helper     = document.getElementById('student-id-helper');

  function updateSuggestedId() {
    const dob = birthInput?.value;
    const mid = midInput?.value;
    if (!dob) return;

    let userName = '';
    try {
      const u = JSON.parse(localStorage.getItem('hireme_user') || '{}');
      const s = JSON.parse(sessionStorage.getItem('hireme-signup') || '{}');
      userName = u.name || s.name || '';
    } catch (_) {}

    const candidate = generateChmsuStudentId(userName, dob, mid);
    if (candidate) {
      if (sIdInput) {
        sIdInput.value = candidate;
        formData.studentId = candidate;
        const wrap = sIdInput.closest('.ob-field__input-wrap');
        wrap?.classList.add('ob-field--focused');
      }
      if (helper) {
        helper.innerHTML = `<span style="color:#10b981; font-weight:600; display:inline-flex; align-items:center; gap:4px;">${icon('check', 13)} Suggested CHMSU Student ID: <code>${candidate}</code></span> <span style="color:#9ca3af; font-size:0.7rem;">(Auto-filled. Editable if yours ends in 01 or differs)</span>`;
      }
    }
  }

  birthInput?.addEventListener('input', updateSuggestedId);
  birthInput?.addEventListener('change', updateSuggestedId);
  midInput?.addEventListener('input', updateSuggestedId);

  // Student ID uppercase & whitespace mask
  sIdInput?.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/\s+/g, '');
    formData.studentId = e.target.value;
  });

  document.querySelectorAll('[data-pick]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.pick;
      const val = btn.dataset.val;
      const hidden = document.getElementById(key);
      if (hidden) hidden.value = val;
      document.querySelectorAll(`[data-pick="${key}"]`).forEach(b =>
        b.classList.toggle('ob-picker__opt--on', b === btn));
    });
  });
}

/* ── Graduate events (employment status chips & student id) ── */
function attachGraduateEvents() {
  attachPickerEvents();
  document.querySelectorAll('[data-emp]').forEach(btn => {
    btn.addEventListener('click', () => {
      formData.graduateEmploymentStatus = btn.dataset.emp;
      document.querySelectorAll('[data-emp]').forEach(b => b.classList.remove('ob-emp-btn--active'));
      btn.classList.add('ob-emp-btn--active');
    });
  });

  const gradSIdInput = document.getElementById('graduate-student-id');
  gradSIdInput?.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/\s+/g, '');
    formData.graduateStudentId = e.target.value;
    const wrap = gradSIdInput.closest('.ob-field__input-wrap');
    wrap?.classList.remove('ob-field__input-wrap--error');
    wrap?.style.removeProperty('border-color');
  });
}

/* ── Photo events ── */
function attachPhotoEvents() {
  const input   = document.getElementById('avatar-input');
  const btn     = document.getElementById('avatar-btn');
  const preview = document.getElementById('avatar-preview');

  btn?.addEventListener('click', () => input?.click());
  preview?.querySelector('.ob-avatar__inner')?.addEventListener('click', () => input?.click());

  input?.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      formData.avatar = e.target.result;
      const inner = document.getElementById('avatar-preview')?.querySelector('.ob-avatar__inner');
      if (inner) {
        inner.innerHTML = `<img src="${formData.avatar}" alt="Avatar" />`;
        inner.classList.add('ob-avatar__inner--pop');
        setTimeout(() => inner.classList.remove('ob-avatar__inner--pop'), 400);
      }
      if (btn) btn.innerHTML = `${svg.camera} Change Photo`;
    };
    reader.readAsDataURL(file);
  });
}

/* ── Security event attachment ── */
function attachSecurityEvents() {
  const pwdInput = document.getElementById('sec-password');
  const confirmInput = document.getElementById('sec-password-confirm');
  const togglePwdBtn = document.getElementById('toggle-sec-pwd');
  const toggleConfirmBtn = document.getElementById('toggle-sec-confirm-pwd');
  const strengthBadge = document.getElementById('sec-strength-badge');
  const matchHint = document.getElementById('sec-match-hint');

  togglePwdBtn?.addEventListener('click', () => {
    const isText = pwdInput.type === 'text';
    pwdInput.type = isText ? 'password' : 'text';
    togglePwdBtn.innerHTML = isText ? icon('eye', 18) : icon('eye-off', 18);
  });

  toggleConfirmBtn?.addEventListener('click', () => {
    const isText = confirmInput.type === 'text';
    confirmInput.type = isText ? 'password' : 'text';
    toggleConfirmBtn.innerHTML = isText ? icon('eye', 18) : icon('eye-off', 18);
  });

  function updateSecurityStatus() {
    const val1 = pwdInput?.value || '';
    const val2 = confirmInput?.value || '';

    if (val1.length > 0) {
      if (val1.length < 8) {
        if (strengthBadge) {
          strengthBadge.textContent = 'Too short (min 8 chars)';
          strengthBadge.style.color = '#EF4444';
        }
      } else {
        if (strengthBadge) {
          strengthBadge.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('check', 13)} Length OK</span>`;
          strengthBadge.style.color = '#10B981';
        }
      }
    } else {
      if (strengthBadge) strengthBadge.textContent = '';
    }

    if (!val2) {
      if (matchHint) matchHint.textContent = '';
      return;
    }
    if (val1 === val2) {
      if (matchHint) {
        matchHint.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('check', 13)} Passwords match</span>`;
        matchHint.style.color = '#10B981';
      }
    } else {
      if (matchHint) {
        matchHint.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${icon('x', 13)} Passwords do not match</span>`;
        matchHint.style.color = '#EF4444';
      }
    }
  }

  pwdInput?.addEventListener('input', updateSecurityStatus);
  confirmInput?.addEventListener('input', updateSecurityStatus);

  confirmInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleNext();
  });

  document.getElementById('skip-pwd-btn')?.addEventListener('click', () => {
    direction = 1;
    currentStep++;
    render();
  });
}

/* ── Init ── */
render();

function showPendingApprovalModal(info) {
  const isGraduate = info.userType === 'graduate';
  const overlay = document.createElement('div');
  overlay.className = 'ob-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.68);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
  overlay.innerHTML = `
    <div class="ob-modal" style="background:var(--bg-elevated, #ffffff);border-radius:18px;max-width:480px;width:100%;padding:36px 30px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.3);border:1px solid var(--border-default, #e5e7eb);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <div style="width:68px;height:68px;margin:0 auto 18px;border-radius:50%;background:rgba(16,185,129,0.12);border:2px solid rgba(16,185,129,0.35);color:#10B981;display:flex;align-items:center;justify-content:center;">
        ${icon('hourglass', 28)}
      </div>
      <h2 style="font-size:1.35rem;font-weight:700;color:var(--text-primary, #111827);margin:0 0 10px;line-height:1.3;">
        ${isGraduate ? 'Alumni Registration Pending Verification' : 'Registration Submitted for Approval'}
      </h2>
      <p style="font-size:0.9rem;color:var(--text-secondary, #4B5563);line-height:1.6;margin:0 0 20px;">
        Thank you, <strong>${escapeHtml(info.name)}</strong>! Your ${isGraduate ? 'alumni' : 'student'} registration with Student ID <strong>${escapeHtml(info.studentId)}</strong> has been recorded.
      </p>
      <div style="background:var(--bg-secondary, #F9FAFB);border:1px solid var(--border-default, #E5E7EB);border-radius:12px;padding:16px 18px;margin-bottom:24px;text-align:left;font-size:0.84rem;line-height:1.55;color:var(--text-secondary, #374151);">
        <div style="font-weight:700;color:#10B981;margin-bottom:5px;display:flex;align-items:center;gap:6px;">
          ${icon('info', 16)} Verification in Progress
        </div>
        ${isGraduate
          ? 'Your account is currently in <strong>Pending</strong> status. The Administrator or Alumni Relations Office will verify your graduation credentials against university archives before your account is activated. You will be able to log in once your record has been confirmed.'
          : 'Your account is currently in <strong>Pending</strong> status. An OJT Coordinator or Administrator will verify your student credentials before your account is activated. You will be able to log in as soon as it is approved.'}
      </div>
      <a href="./index.html" class="ob-btn ob-btn--primary ob-btn--full" style="margin-top: 4px;">
        Return to Sign In
      </a>
    </div>
  `;
  document.body.appendChild(overlay);
}
