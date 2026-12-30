/**
 * CHMSU HireMe — Login Page (Split-Panel Redesign)
 */

import './styles/variables.css';
import './styles/reset.css';
import './styles/login.css';
import './styles/company-register.css';
import { icon } from './icons.js';
import { openTermsReader } from '@shared/terms-policy.js';

/* ── Theme ── */
const savedTheme = localStorage.getItem('hireme-theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

/* ── Safe HTML Escaper ── */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ── Name Formatting Helpers ── */
function normalizeMiddleInitial(val) {
  const clean = String(val || '').replace(/[^A-Za-z]/g, '');
  return clean ? clean[0].toUpperCase() : '';
}

function formatFullName(firstName, lastName, middleInitial) {
  const first = String(firstName || '').trim().replace(/\s+/g, ' ');
  const last  = String(lastName || '').trim().replace(/\s+/g, ' ');
  const mi    = normalizeMiddleInitial(middleInitial);
  if (!first && !last) return '';
  if (!first) return last;
  if (!last) return first;
  return mi ? `${first} ${mi}. ${last}` : `${first} ${last}`;
}

/* ── CHMSU Student ID Generator ── */
function generateChmsuStudentId(nameInput, birthDate, middleName) {
  if (!birthDate) return '';
  const partsDate = String(birthDate).split('-');
  if (partsDate.length !== 3) return '';
  const yyyy = partsDate[0];
  const mm   = partsDate[1].padStart(2, '0');
  const dd   = partsDate[2].padStart(2, '0');
  const yy   = yyyy.slice(-2);
  const datePart = `${mm}${dd}${yy}`;

  const extractInitial = (val) => {
    const clean = String(val || '').replace(/[^A-Za-z]/g, '');
    return clean ? clean[0].toUpperCase() : 'X';
  };

  let firstInitial = 'X';
  let middleInitial = 'X';
  let lastInitial = 'X';

  if (nameInput && typeof nameInput === 'object') {
    firstInitial  = extractInitial(nameInput.firstName);
    lastInitial   = extractInitial(nameInput.lastName);
    middleInitial = extractInitial(nameInput.middleInitial ?? middleName);
  } else {
    const cleanName = (nameInput || '').trim();
    const parts = cleanName.split(/\s+/).filter(Boolean);

    if (parts.length === 1) {
      lastInitial = extractInitial(parts[0]);
      firstInitial = lastInitial;
    } else if (parts.length === 2) {
      firstInitial = extractInitial(parts[0]);
      lastInitial = extractInitial(parts[1]);
      if (middleName && middleName.trim()) {
        middleInitial = extractInitial(middleName);
      }
    } else if (parts.length >= 3) {
      firstInitial = extractInitial(parts[0]);
      lastInitial = extractInitial(parts[parts.length - 1]);
      if (middleName && middleName.trim()) {
        middleInitial = extractInitial(middleName);
      } else {
        const candidateMiddle = parts[1].replace(/[^A-Za-z]/g, '');
        if (candidateMiddle) {
          middleInitial = candidateMiddle[0].toUpperCase();
        }
      }
    }
  }

  const initials = `${lastInitial}${firstInitial}${middleInitial}`;
  return `${initials}${datePart}00`;
}

/* ── State ── */
const urlParams = new URLSearchParams(window.location.search);
const validViews = ['signin', 'signup', 'company-signup', 'company-success', 'forgot', 'forgot-success'];
const reqView = urlParams.get('view');
let currentView = validViews.includes(reqView) ? reqView : 'signin';
let resetSuccess = urlParams.get('reset') === 'success';
let resetRequestedEmail = '';
let resendTimer = null;
let resendSeconds = 60;

/* ── App root ── */
const app = document.getElementById('app');

/* ═══════════════════════════════════════
   RENDER
   ═══════════════════════════════════════ */
function render() {
  const isSignin        = currentView === 'signin';
  const isCompanySignup = currentView === 'company-signup';
  const isSuccess       = currentView === 'company-success';
  const isSignup        = currentView === 'signup';
  const isForgot        = currentView === 'forgot';
  const isForgotSuccess = currentView === 'forgot-success';

  app.innerHTML = `
    <div class="login-root">

      <!-- ══ LEFT BRAND PANEL ══ -->
      <aside class="lp-brand" aria-hidden="true">
        <div class="lp-aurora">
          <div class="lp-aurora__blob lp-aurora__blob--1"></div>
          <div class="lp-aurora__blob lp-aurora__blob--2"></div>
          <div class="lp-aurora__blob lp-aurora__blob--3"></div>
          <div class="lp-aurora__blob lp-aurora__blob--4"></div>
        </div>
        <div class="lp-grid"></div>

        <div class="lp-brand-content">
          <div class="lp-logo">
            <div class="lp-logo__mark">H</div>
            <span class="lp-logo__name">Hire<em>Me</em></span>
          </div>

          <h1 class="lp-headline">
            ${isCompanySignup || isSuccess
              ? 'Partner with<br><span>CHMSU HireMe.</span>'
              : (isForgot || isForgotSuccess
                ? 'Account Recovery<br><span>CHMSU HireMe.</span>'
                : 'Connect. Learn.<br><span>Launch Your Career.</span>')}
          </h1>
          <p class="lp-subtitle">
            ${isCompanySignup || isSuccess
              ? 'Register your company and connect with talented CHMSU students ready for OJT and career opportunities.'
              : (isForgot || isForgotSuccess
                ? 'Verify your registered email address to receive a secure link and reset your password.'
                : 'CHMSU\'s official OJT and career management platform — built for students, OJT coordinators, and companies to collaborate seamlessly.')}
          </p>

          ${isCompanySignup || isSuccess ? `
          <div class="lp-company-perks">
            <div class="lp-perk">
              <div class="lp-perk__icon" style="color:#34d399">${icon('target', 20)}</div>
              <div class="lp-perk__text">
                <div class="lp-perk__title">Access Top Talent</div>
                <div class="lp-perk__desc">Recruit from 1,200+ qualified CHMSU students</div>
              </div>
            </div>
            <div class="lp-perk">
              <div class="lp-perk__icon" style="color:#60a5fa">${icon('clipboard-list', 20)}</div>
              <div class="lp-perk__text">
                <div class="lp-perk__title">Post OJT Slots</div>
                <div class="lp-perk__desc">Easily manage internship openings and applications</div>
              </div>
            </div>
            <div class="lp-perk">
              <div class="lp-perk__icon" style="color:#fbbf24">${icon('handshake', 20)}</div>
              <div class="lp-perk__text">
                <div class="lp-perk__title">MOA Partnership</div>
                <div class="lp-perk__desc">Formalize your partnership with CHMSU CIER</div>
              </div>
            </div>
          </div>
          ` : `
          <div class="lp-deck">
            <div class="lp-deck-card" style="--dur:4.5s;--delay:0s">
              <div class="lp-deck-card__icon" style="background:rgba(74,108,247,0.15);color:#818CF8">${icon('graduation-cap', 19)}</div>
              <div class="lp-deck-card__text">
                <div class="lp-deck-card__title">Students</div>
                <div class="lp-deck-card__desc">Track OJT, build portfolio, find placements</div>
              </div>
              <div class="lp-deck-card__pill">Active</div>
            </div>
            <div class="lp-deck-card" style="--dur:5s;--delay:-1.5s">
              <div class="lp-deck-card__icon" style="background:rgba(6,182,212,0.15);color:#38bdf8">${icon('shield', 19)}</div>
              <div class="lp-deck-card__text">
                <div class="lp-deck-card__title">OJT Coordinators</div>
                <div class="lp-deck-card__desc">Evaluate interns, submit assessments</div>
              </div>
              <div class="lp-deck-card__pill">Ready</div>
            </div>
            <div class="lp-deck-card" style="--dur:3.8s;--delay:-3s">
              <div class="lp-deck-card__icon" style="background:rgba(245,158,11,0.15);color:#fbbf24">${icon('building-2', 19)}</div>
              <div class="lp-deck-card__text">
                <div class="lp-deck-card__title">Companies</div>
                <div class="lp-deck-card__desc">Post OJT slots, manage applicants</div>
              </div>
              <div class="lp-deck-card__pill">Hiring</div>
            </div>
          </div>
          `}

          <div class="lp-stats">
            <div class="lp-stat">
              <div class="lp-stat__value">1,200+</div>
              <div class="lp-stat__label">Students</div>
            </div>
            <div class="lp-stat">
              <div class="lp-stat__value">300+</div>
              <div class="lp-stat__label">Companies</div>
            </div>
            <div class="lp-stat">
              <div class="lp-stat__value">98%</div>
              <div class="lp-stat__label">Placement Rate</div>
            </div>
          </div>
        </div>
      </aside>

      <!-- ══ RIGHT FORM PANEL ══ -->
      <main class="lp-form-panel">
        <div class="lp-form-inner">

          <button class="login-theme-toggle" id="theme-toggle" aria-label="Toggle theme">
            ${document.documentElement.getAttribute('data-theme') === 'dark' ? icon('sun', 18) : icon('moon', 18)}
          </button>

          <div class="login-logo">
            <div class="login-logo__icon">H</div>
            <span class="login-logo__text">Hire<span>Me</span></span>
          </div>

          ${isSuccess ? renderSuccessView() : ''}
          ${isCompanySignup ? renderCompanySignupForm() : ''}
          ${isForgot ? renderForgotPasswordForm() : ''}
          ${isForgotSuccess ? renderForgotPasswordSuccess() : ''}
          ${!isCompanySignup && !isSuccess && !isForgot && !isForgotSuccess ? renderStandardForm(isSignin, isSignup) : ''}

        </div>
      </main>
    </div>
  `;

  attachEvents();
}

/* ─── Standard Sign In / Sign Up form ─── */
function renderStandardForm(isSignin, isSignup) {
  return `
    ${resetSuccess && isSignin ? `
    <div style="background: rgba(16, 185, 129, 0.12); border: 1.5px solid #10B981; border-radius: 12px; padding: 14px 16px; margin-bottom: 1.25rem; display: flex; align-items: flex-start; gap: 10px; color: #065F46; font-size: 0.84rem; line-height: 1.5;">
      <span style="flex-shrink: 0; display: inline-flex; align-items: center; color: #10B981; margin-top: 1px;">${icon('check', 18)}</span>
      <div>
        <strong style="display: block; color: #047857; margin-bottom: 2px; font-size: 0.88rem;">Password Reset Successful!</strong>
        Your password has been updated. You can now sign in with your new password.
      </div>
    </div>
    ` : ''}

    <div class="login-header">
      <h2 class="login-header__title">${isSignin ? 'Welcome back' : 'Create account'}</h2>
      <p class="login-header__subtitle">
        ${isSignin
          ? 'Sign in to your HireMe account to continue.'
          : 'Join CHMSU HireMe — it only takes a minute.'}
      </p>
    </div>

    <!-- Tabs -->
    <div class="login-tabs" role="tablist">
      <button class="login-tabs__btn ${isSignin ? 'login-tabs__btn--active' : ''}"
        id="tab-signin" role="tab" aria-selected="${isSignin}" data-tab="signin">Sign In</button>
      <button class="login-tabs__btn ${!isSignin ? 'login-tabs__btn--active' : ''}"
        id="tab-signup" role="tab" aria-selected="${!isSignin}" data-tab="signup">Sign Up</button>
      <div class="login-tabs__slider ${!isSignin ? 'login-tabs__slider--right' : ''}"></div>
    </div>

    <!-- Social Buttons -->
    <div class="login-social">
      <button class="login-social__btn" id="google-btn" type="button">
        <span class="login-social__btn-icon">
          <svg width="18" height="18" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
        </span>
        Google
      </button>
      <button class="login-social__btn" id="linkedin-btn" type="button">
        <span class="login-social__btn-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#0A66C2"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
        </span>
        LinkedIn
      </button>
    </div>

    <div class="login-divider">
      <div class="login-divider__line"></div>
      <span class="login-divider__text">or continue with email</span>
      <div class="login-divider__line"></div>
    </div>

    <!-- Form -->
    <form class="login-form" id="login-form" novalidate>
      <div id="login-status-alert" style="display:none;"></div>
      ${!isSignin ? `
      <div class="lf-row-2">
        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-first-name">
            <span class="lf-field__icon">${icon('user', 18)}</span>
            <input class="lf-field__input" type="text" id="first-name" name="first_name"
              placeholder="x" autocomplete="given-name" />
            <label class="lf-field__label" for="first-name">First Name</label>
          </div>
          <span class="lf-field__error" id="err-first-name"></span>
        </div>

        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-last-name">
            <span class="lf-field__icon">${icon('user', 18)}</span>
            <input class="lf-field__input" type="text" id="last-name" name="last_name"
              placeholder="x" autocomplete="family-name" />
            <label class="lf-field__label" for="last-name">Last Name</label>
          </div>
          <span class="lf-field__error" id="err-last-name"></span>
        </div>
      </div>

      <div class="lf-row-meta">
        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-middle-name">
            <span class="lf-field__icon">${icon('user', 18)}</span>
            <input class="lf-field__input" type="text" id="middle-name" name="middle_name" maxlength="1"
              placeholder="x" autocomplete="additional-name" style="text-transform: uppercase;" />
            <label class="lf-field__label" for="middle-name">Middle Initial</label>
          </div>
          <span class="lf-field__error" id="err-middle-name"></span>
        </div>

        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-birth-date">
            <span class="lf-field__icon">${icon('calendar', 18)}</span>
            <input class="lf-field__input" type="date" id="birth-date" name="birth_date"
              placeholder="x" />
            <label class="lf-field__label lf-field__label--float" for="birth-date">Birthdate</label>
          </div>
          <span class="lf-field__error" id="err-birth-date"></span>
        </div>
      </div>

      <div id="signup-id-preview" style="display:none; margin: -2px 0 10px; padding: 9px 12px; background: rgba(0, 89, 48, 0.06); border: 1.5px solid rgba(0, 89, 48, 0.2); border-radius: 12px; font-size: 0.78rem; color: var(--color-primary); align-items: center; justify-content: space-between;">
        <span style="display:inline-flex;align-items:center;gap:6px;">${icon('lightbulb', 14)} Suggested Student ID: <strong id="signup-preview-val" style="font-family: monospace; letter-spacing: 0.6px; font-size: 0.88rem;"></strong></span>
        <span style="font-size: 0.68rem; color: var(--text-tertiary);">CHMSU format</span>
      </div>
      ` : ''}

      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-email">
          <span class="lf-field__icon">${icon('mail', 18)}</span>
          <input class="lf-field__input" type="email" id="email" name="email"
            placeholder="x" autocomplete="email" />
          <label class="lf-field__label" for="email">Email Address</label>
        </div>
        <span class="lf-field__error" id="err-email"></span>
      </div>

      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-password">
          <span class="lf-field__icon">${icon('lock', 18)}</span>
          <input class="lf-field__input" type="password" id="password" name="password"
            placeholder="x" autocomplete="${isSignin ? 'current-password' : 'new-password'}" />
          <label class="lf-field__label" for="password">Password</label>
          <button class="lf-field__toggle" id="pw-toggle" type="button" aria-label="Toggle password visibility">
            ${icon('eye', 18)}
          </button>
        </div>
        <span class="lf-field__error" id="err-password"></span>
        ${!isSignin ? `
        <div class="pw-strength" id="pw-strength">
          <div class="pw-strength__bar" id="ps-1"></div>
          <div class="pw-strength__bar" id="ps-2"></div>
          <div class="pw-strength__bar" id="ps-3"></div>
          <div class="pw-strength__bar" id="ps-4"></div>
        </div>
        <div class="pw-strength__label" id="pw-label"></div>
        ` : ''}
      </div>

      ${isSignin ? `
      <div class="login-options">
        <label class="login-remember">
          <input class="login-remember__checkbox" type="checkbox" id="remember" />
          Remember me
        </label>
        <a class="login-forgot" href="#">Forgot password?</a>
      </div>
      ` : `
      <div class="lf-terms-group" style="margin: 0.85rem 0 1.15rem; text-align: left;">
        <label style="display: flex; align-items: flex-start; gap: 8px; cursor: pointer; font-size: 0.82rem; color: var(--text-secondary); line-height: 1.45;">
          <input type="checkbox" id="signup-terms-chk" style="margin-top: 2px; width: 16px; height: 16px; accent-color: var(--color-primary); cursor: pointer; flex-shrink: 0;" required />
          <span>I have read and agree to the CHMSU HireMe <a href="#" id="link-signup-terms" style="color: var(--color-primary); font-weight: 600; text-decoration: underline;">Terms of Service</a> and <a href="#" id="link-signup-privacy" style="color: var(--color-primary); font-weight: 600; text-decoration: underline;">Privacy Policy</a>.</span>
        </label>
        <span class="lf-field__error" id="err-terms" style="margin-top: 4px; display: block;"></span>
      </div>
      `}

      <button class="login-submit" id="submit-btn" type="submit">
        <span id="submit-label">${isSignin ? 'Sign In' : 'Create Account'}</span>
      </button>
    </form>

    ${!isSignin ? `
    <!-- Company Registration CTA -->
    <div class="cr-cta-banner" id="company-cta">
      <div class="cr-cta-banner__icon" style="display:inline-flex;align-items:center;justify-content:center;color:#D97706;">${icon('building-2', 22)}</div>
      <div class="cr-cta-banner__text">
        <span class="cr-cta-banner__title">Are you a company?</span>
        <span class="cr-cta-banner__desc">Register your business to post OJT slots and job openings</span>
      </div>
      <button class="cr-cta-banner__btn" id="go-company-signup">
        Register Company ${icon('arrow-right', 14)}
      </button>
    </div>
    ` : ''}

    <p class="login-toggle">
      ${isSignin ? "Don't have an account?" : 'Already have an account?'}
      <span class="login-toggle__link" id="view-toggle">
        ${isSignin ? 'Sign Up' : 'Sign In'}
      </span>
    </p>

    <p class="login-footer">
      By continuing you agree to our <a href="#">Terms</a> and <a href="#">Privacy Policy</a>.
    </p>

    <a class="login-admin-link" href="./admin-login.html">Admin Login</a>
  `;
}

/* ─── Company Sign-Up Form ─── */
function renderCompanySignupForm() {
  return `
    <div class="login-header">
      <h2 class="login-header__title">Register Your Company</h2>
      <p class="login-header__subtitle">
        Create a free account. Full access unlocks once admin approves your profile and MOA is signed.
      </p>
    </div>

    <!-- MOA notice banner -->
    <div class="cr-notice">
      <div class="cr-notice__icon">${icon('info', 15)}</div>
      <div class="cr-notice__text">
        Your account will be <strong>Pending</strong> until our CIER team verifies your profile and a Memorandum of Agreement is established. You will receive a confirmation email after registering.
      </div>
    </div>

    <form class="login-form cr-form" id="company-form" novalidate>

      <!-- Row 1: Company Name -->
      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-cr-company">
          <span class="lf-field__icon">${icon('building-2', 18)}</span>
          <input class="lf-field__input" type="text" id="cr-company" name="company_name"
            placeholder="x" autocomplete="organization" />
          <label class="lf-field__label" for="cr-company">Company Name</label>
        </div>
        <span class="lf-field__error" id="err-cr-company"></span>
      </div>

      <!-- Row 2: Industry + Location (two columns) -->
      <div class="cr-row2">
        <div class="lf-field">
          <div class="lf-field__wrap cr-select-wrap" id="wrap-cr-industry">
            <span class="lf-field__icon">${icon('briefcase', 18)}</span>
            <select class="lf-field__input cr-select" id="cr-industry" name="industry" required>
              <option value="" disabled selected hidden>Select industry…</option>
              <option value="Software Development">Software Development</option>
              <option value="IT Consulting">IT Consulting</option>
              <option value="Cloud Services">Cloud Services</option>
              <option value="Data Analytics &amp; AI">Data Analytics &amp; AI</option>
              <option value="Cybersecurity">Cybersecurity</option>
              <option value="Digital Design &amp; UX">Digital Design &amp; UX</option>
              <option value="IT Outsourcing">IT Outsourcing</option>
              <option value="Telecommunications">Telecommunications</option>
              <option value="BPO / Call Center">BPO / Call Center</option>
              <option value="Accounting &amp; Finance">Accounting &amp; Finance</option>
              <option value="Marketing &amp; Advertising">Marketing &amp; Advertising</option>
              <option value="Manufacturing">Manufacturing</option>
              <option value="Healthcare &amp; Medical">Healthcare &amp; Medical</option>
              <option value="Education">Education</option>
              <option value="Government">Government</option>
              <option value="Non-profit / NGO">Non-profit / NGO</option>
              <option value="Retail &amp; E-commerce">Retail &amp; E-commerce</option>
              <option value="Hospitality &amp; Tourism">Hospitality &amp; Tourism</option>
              <option value="Construction &amp; Engineering">Construction &amp; Engineering</option>
              <option value="Logistics &amp; Transportation">Logistics &amp; Transportation</option>
              <option value="Other">Other</option>
            </select>
            <label class="lf-field__label" for="cr-industry">Industry</label>
            <span class="cr-select-arrow" aria-hidden="true">${icon('chevron-down', 16)}</span>
          </div>
          <span class="lf-field__error" id="err-cr-industry"></span>
        </div>
        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-cr-location">
            <span class="lf-field__icon">${icon('map-pin', 18)}</span>
            <input class="lf-field__input" type="text" id="cr-location" name="location"
              placeholder="x" />
            <label class="lf-field__label" for="cr-location">City / Location</label>
          </div>
        </div>
      </div>

      <!-- Row 3: Contact Person + Phone (two columns) -->
      <div class="cr-row2">
        <div class="lf-field">
          <div class="lf-field__wrap" id="wrap-cr-contact">
            <span class="lf-field__icon">${icon('user', 18)}</span>
            <input class="lf-field__input" type="text" id="cr-contact" name="contact_person"
              placeholder="x" />
            <label class="lf-field__label" for="cr-contact">Contact Person</label>
          </div>
          <span class="lf-field__error" id="err-cr-contact"></span>
        </div>
        <div class="lf-field">
          <div class="lf-field__wrap">
            <span class="lf-field__icon">${icon('phone', 18)}</span>
            <input class="lf-field__input" type="text" id="cr-phone" name="phone"
              placeholder="x" />
            <label class="lf-field__label" for="cr-phone">Phone Number</label>
          </div>
        </div>
      </div>

      <!-- Row 4: Email -->
      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-cr-email">
          <span class="lf-field__icon">${icon('mail', 18)}</span>
          <input class="lf-field__input" type="email" id="cr-email" name="email"
            placeholder="x" autocomplete="email" />
          <label class="lf-field__label" for="cr-email">Official Email Address</label>
        </div>
        <span class="lf-field__error" id="err-cr-email"></span>
      </div>

      <!-- Row 5: Password -->
      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-cr-password">
          <span class="lf-field__icon">${icon('lock', 18)}</span>
          <input class="lf-field__input" type="password" id="cr-password" name="password"
            placeholder="x" autocomplete="new-password" />
          <label class="lf-field__label" for="cr-password">Password</label>
          <button class="lf-field__toggle" id="cr-pw-toggle" type="button" aria-label="Toggle password visibility">
            ${icon('eye', 18)}
          </button>
        </div>
        <span class="lf-field__error" id="err-cr-password"></span>
        <div class="pw-strength" id="cr-pw-strength">
          <div class="pw-strength__bar" id="cr-ps-1"></div>
          <div class="pw-strength__bar" id="cr-ps-2"></div>
          <div class="pw-strength__bar" id="cr-ps-3"></div>
          <div class="pw-strength__bar" id="cr-ps-4"></div>
        </div>
        <div class="pw-strength__label" id="cr-pw-label"></div>
      </div>

      <!-- Row 6: Confirm Password -->
      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-cr-confirm">
          <span class="lf-field__icon">${icon('shield-check', 18)}</span>
          <input class="lf-field__input" type="password" id="cr-confirm" name="password_confirmation"
            placeholder="x" autocomplete="new-password" />
          <label class="lf-field__label" for="cr-confirm">Confirm Password</label>
          <button class="lf-field__toggle" id="cr-confirm-toggle" type="button" aria-label="Toggle confirm password">
            ${icon('eye', 18)}
          </button>
        </div>
        <span class="lf-field__error" id="err-cr-confirm"></span>
      </div>

      <!-- Server error -->
      <div id="cr-server-error" class="cr-server-error" style="display:none;"></div>

      <div class="lf-terms-group" style="margin: 0.85rem 0 1.25rem; text-align: left;">
        <label style="display: flex; align-items: flex-start; gap: 8px; cursor: pointer; font-size: 0.82rem; color: var(--text-secondary); line-height: 1.45;">
          <input type="checkbox" id="cr-terms-chk" style="margin-top: 2px; width: 16px; height: 16px; accent-color: var(--color-primary); cursor: pointer; flex-shrink: 0;" required />
          <span>I represent this company and agree to the CHMSU HireMe <a href="#" id="link-cr-terms" style="color: var(--color-primary); font-weight: 600; text-decoration: underline;">Terms of Service</a> and <a href="#" id="link-cr-privacy" style="color: var(--color-primary); font-weight: 600; text-decoration: underline;">Privacy Policy</a>.</span>
        </label>
        <span class="lf-field__error" id="err-cr-terms" style="margin-top: 4px; display: block;"></span>
      </div>

      <button class="login-submit" id="cr-submit" type="submit">
        <span id="cr-submit-label">${icon('building-2', 16)} Register Company</span>
      </button>
    </form>

    <p class="login-toggle">
      Already have an account?
      <span class="login-toggle__link" id="back-to-signin">Sign In</span>
    </p>

    <p class="login-footer">
      Review our <a href="#" id="link-footer-terms">Terms of Service</a> and <a href="#" id="link-footer-privacy">Privacy Policy</a>.
    </p>

    <a class="login-admin-link" href="./admin-login.html">Admin Login</a>
  `;
}

/* ─── Company Registration Success View ─── */
function renderSuccessView() {
  const info = JSON.parse(sessionStorage.getItem('cr-success') || '{}');
  return `
    <div class="cr-success">
      <div class="cr-success__icon-wrap">
        <div class="cr-success__ring cr-success__ring--1"></div>
        <div class="cr-success__ring cr-success__ring--2"></div>
        <div class="cr-success__icon">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
            <polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
        </div>
      </div>

      <h2 class="cr-success__title">Registration Submitted!</h2>
      <p class="cr-success__subtitle">
        <strong>${info.company || 'Your company'}</strong> has been successfully registered on CHMSU HireMe.
      </p>

      <div class="cr-success__status-card">
        <div class="cr-success__status-row">
          <span class="cr-success__status-label">Account Status</span>
          <span class="cr-success__badge cr-success__badge--pending">${icon('hourglass', 13)} Pending Review</span>
        </div>
        <div class="cr-success__status-row">
          <span class="cr-success__status-label">MOA Status</span>
          <span class="cr-success__badge cr-success__badge--moa">${icon('clipboard-list', 13)} Not Yet Established</span>
        </div>
        <div class="cr-success__status-row">
          <span class="cr-success__status-label">Email Sent To</span>
          <span class="cr-success__email">${info.email || '—'}</span>
        </div>
      </div>

      <div class="cr-success__steps">
        <div class="cr-success__step">
          <div class="cr-success__step-dot cr-success__step-dot--done">${icon('check', 13)}</div>
          <div class="cr-success__step-text">Account created &amp; confirmation email sent</div>
        </div>
        <div class="cr-success__step">
          <div class="cr-success__step-dot cr-success__step-dot--wait">2</div>
          <div class="cr-success__step-text">Admin reviews your company profile</div>
        </div>
        <div class="cr-success__step">
          <div class="cr-success__step-dot cr-success__step-dot--wait">3</div>
          <div class="cr-success__step-text">MOA signed → full access to post OJT &amp; jobs</div>
        </div>
      </div>

      <p class="cr-success__note">
        You can already <strong>log in</strong> to explore your company dashboard while your profile is under review.
      </p>

      <button class="login-submit" id="go-to-dashboard" type="button" style="margin-top:0.5rem;">
        Go to My Dashboard ${icon('arrow-right', 16)}
      </button>

      <p class="login-toggle" style="margin-top:1rem;">
        <span class="login-toggle__link" id="back-to-signin-from-success">← Back to Sign In</span>
      </p>
    </div>
  `;
}

/* ─── Forgot Password Request Form ─── */
function renderForgotPasswordForm() {
  return `
    <div class="login-header">
      <h2 class="login-header__title">Reset Password</h2>
      <p class="login-header__subtitle">
        Enter your registered email address and we'll send you a secure link to reset your password.
      </p>
    </div>

    <form class="login-form" id="forgot-form" novalidate>
      <div class="lf-field">
        <div class="lf-field__wrap" id="wrap-forgot-email">
          <span class="lf-field__icon">${icon('mail', 18)}</span>
          <input class="lf-field__input" type="email" id="forgot-email" name="email"
            placeholder="x" autocomplete="email" autofocus />
          <label class="lf-field__label" for="forgot-email">Email Address</label>
        </div>
        <span class="lf-field__error" id="err-forgot-email"></span>
      </div>

      <div style="font-size: 0.76rem; color: var(--text-tertiary); line-height: 1.5; padding: 0 2px; display: flex; align-items: flex-start; gap: 6px;">
        <span style="display: inline-flex; flex-shrink: 0; color: var(--color-primary); margin-top: 1px;">${icon('lightbulb', 14)}</span>
        <span>Works for students, OJT coordinators, company partners, and alumni. Make sure to enter your official registered email.</span>
      </div>

      <button class="login-submit" id="forgot-submit-btn" type="submit">
        <span id="forgot-submit-label">Send Reset Link</span>
      </button>

      <p class="login-toggle" style="margin-top: 1.25rem;">
        <span class="login-toggle__link" id="back-to-signin-from-forgot">
          ← Back to Sign In
        </span>
      </p>
    </form>
  `;
}

/* ─── Forgot Password Success Confirmation ─── */
function renderForgotPasswordSuccess() {
  return `
    <div style="text-align: center; padding: 0.5rem 0;">
      <div style="width: 68px; height: 68px; border-radius: 50%; background: rgba(0, 89, 48, 0.1); color: var(--color-primary); display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem; box-shadow: 0 4px 16px rgba(0, 89, 48, 0.12);">
        ${icon('mail', 28)}
      </div>

      <h2 class="login-header__title" style="margin-bottom: 0.5rem;">Check Your Email</h2>
      <p class="login-header__subtitle" style="margin-bottom: 1.5rem; line-height: 1.6;">
        If an account exists for this email, we've sent a password reset link to<br>
        <strong style="color: var(--text-primary); font-size: 0.95rem; display: inline-block; margin-top: 4px;">${escapeHtml(resetRequestedEmail)}</strong>
      </p>

      <div style="background: var(--bg-secondary); border: 1.5px solid var(--border-default); border-radius: 12px; padding: 14px 16px; margin-bottom: 1.5rem; text-align: left; font-size: 0.82rem; color: var(--text-secondary); line-height: 1.55;">
        <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
          <span style="display: inline-flex; color: var(--color-primary);">${icon('timer', 15)}</span> Link expires in 60 minutes
        </div>
        Click the link in your email to choose a new password. If you don't see it within a minute, please check your <strong>Spam</strong> or <strong>Junk</strong> folder.
      </div>

      <button class="login-submit" id="btn-resend-forgot" type="button" style="margin-bottom: 1rem; background: var(--bg-elevated); color: var(--color-primary); border: 1.5px solid var(--border-default); box-shadow: none;">
        <span id="resend-forgot-label">Resend Reset Link</span>
      </button>

      <p class="login-toggle">
        <span class="login-toggle__link" id="back-to-signin-from-success">
          ← Return to Sign In
        </span>
      </p>
    </div>
  `;
}

/* ═══════════════════════════════════════
   EVENTS
   ═══════════════════════════════════════ */
function attachEvents() {
  // Theme toggle
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('hireme-theme', next);
    render();
  });

  // Tab switch
  document.querySelectorAll('.login-tabs__btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentView = btn.dataset.tab;
      render();
    });
  });

  // Toggle link (sign in ↔ sign up)
  document.getElementById('view-toggle')?.addEventListener('click', () => {
    currentView = currentView === 'signin' ? 'signup' : 'signin';
    render();
  });

  // Company CTA button
  document.getElementById('go-company-signup')?.addEventListener('click', () => {
    currentView = 'company-signup';
    render();
  });

  // Back to sign in from company form
  document.getElementById('back-to-signin')?.addEventListener('click', () => {
    currentView = 'signin';
    render();
  });

  // Back to sign in from success page
  document.getElementById('back-to-signin-from-success')?.addEventListener('click', () => {
    sessionStorage.removeItem('cr-success');
    currentView = 'signin';
    render();
  });

  // Go to dashboard from success page
  document.getElementById('go-to-dashboard')?.addEventListener('click', () => {
    window.location.href = '/company/';
  });

  // Password toggle — standard form
  document.getElementById('pw-toggle')?.addEventListener('click', () => {
    const input = document.getElementById('password');
    const btn = document.getElementById('pw-toggle');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = icon(isHidden ? 'eye-off' : 'eye', 18);
  });

  // Password toggle — company form
  document.getElementById('cr-pw-toggle')?.addEventListener('click', () => {
    const input = document.getElementById('cr-password');
    const btn = document.getElementById('cr-pw-toggle');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = icon(isHidden ? 'eye-off' : 'eye', 18);
  });

  // Confirm password toggle
  document.getElementById('cr-confirm-toggle')?.addEventListener('click', () => {
    const input = document.getElementById('cr-confirm');
    const btn = document.getElementById('cr-confirm-toggle');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = icon(isHidden ? 'eye-off' : 'eye', 18);
  });

  // Input clear alerts — standard signin
  document.getElementById('email')?.addEventListener('input', () => {
    if (currentView === 'signin') {
      const alertBox = document.getElementById('login-status-alert');
      if (alertBox) { alertBox.style.display = 'none'; alertBox.innerHTML = ''; }
    }
  });

  // Password strength & clear alert — standard signup/signin
  document.getElementById('password')?.addEventListener('input', (e) => {
    if (currentView === 'signup') {
      updatePasswordStrength(e.target.value, 'ps', 'pw-label');
    } else {
      const alertBox = document.getElementById('login-status-alert');
      if (alertBox) { alertBox.style.display = 'none'; alertBox.innerHTML = ''; }
    }
  });

  // Password strength — company form
  document.getElementById('cr-password')?.addEventListener('input', (e) => {
    updatePasswordStrength(e.target.value, 'cr-ps', 'cr-pw-label');
  });

  // Social buttons (OAuth: Google & LinkedIn)
  document.getElementById('google-btn')?.addEventListener('click', () => {
    handleSocialLogin('google');
  });
  document.getElementById('linkedin-btn')?.addEventListener('click', () => {
    handleSocialLogin('linkedin');
  });

  // Form submit — standard
  document.getElementById('login-form')?.addEventListener('submit', handleSubmit);

  // Live CHMSU Student ID Suggestion preview on signup
  const firstNameInput = document.getElementById('first-name');
  const lastNameInput  = document.getElementById('last-name');
  const birthInput     = document.getElementById('birth-date');
  const middleInput    = document.getElementById('middle-name');
  const previewBox     = document.getElementById('signup-id-preview');
  const previewVal     = document.getElementById('signup-preview-val');

  function updateSignupIdPreview() {
    const fn = firstNameInput?.value.trim() || '';
    const ln = lastNameInput?.value.trim() || '';
    const b  = birthInput?.value || '';
    const m  = middleInput?.value.trim() || '';
    if (fn && ln && b) {
      const candidate = generateChmsuStudentId({ firstName: fn, lastName: ln, middleInitial: m }, b);
      if (candidate && previewBox && previewVal) {
        previewVal.textContent = candidate;
        previewBox.style.display = 'flex';
        return;
      }
    }
    if (previewBox) {
      previewBox.style.display = 'none';
    }
  }

  firstNameInput?.addEventListener('input', () => {
    clearFieldError('first-name');
    updateSignupIdPreview();
  });
  lastNameInput?.addEventListener('input', () => {
    clearFieldError('last-name');
    updateSignupIdPreview();
  });
  birthInput?.addEventListener('input', () => {
    clearFieldError('birth-date');
    updateSignupIdPreview();
  });
  birthInput?.addEventListener('change', () => {
    clearFieldError('birth-date');
    updateSignupIdPreview();
  });
  middleInput?.addEventListener('input', (e) => {
    e.target.value = normalizeMiddleInitial(e.target.value);
    clearFieldError('middle-name');
    updateSignupIdPreview();
  });

  document.getElementById('email')?.addEventListener('input', () => {
    if (currentView === 'signup') clearFieldError('email');
  });
  document.getElementById('password')?.addEventListener('input', () => {
    if (currentView === 'signup') clearFieldError('password');
  });
  document.getElementById('signup-terms-chk')?.addEventListener('change', () => {
    clearFieldError('terms');
  });

  // Form submit — company
  document.getElementById('company-form')?.addEventListener('submit', handleCompanySubmit);

  // Industry select handler — sync floating label & clear field error on selection
  const crIndustry = document.getElementById('cr-industry');
  if (crIndustry) {
    if (crIndustry.value) crIndustry.classList.add('has-value');
    crIndustry.addEventListener('change', () => {
      crIndustry.classList.toggle('has-value', Boolean(crIndustry.value));
      if (crIndustry.value) {
        const wrap = document.getElementById('wrap-cr-industry');
        const err  = document.getElementById('err-cr-industry');
        wrap?.classList.remove('lf-field__wrap--error');
        if (err) {
          err.textContent = '';
          err.classList.remove('lf-field__error--visible');
        }
      }
    });
  }

  // Forgot password link click
  document.querySelector('.login-forgot')?.addEventListener('click', (e) => {
    e.preventDefault();
    clearErrors();
    currentView = 'forgot';
    render();
  });

  // Back to sign in from forgot form
  document.getElementById('back-to-signin-from-forgot')?.addEventListener('click', () => {
    clearErrors();
    currentView = 'signin';
    render();
  });

  // Form submit — forgot password
  document.getElementById('forgot-form')?.addEventListener('submit', handleForgotSubmit);

  // Resend reset email
  document.getElementById('btn-resend-forgot')?.addEventListener('click', handleForgotResend);

  // Terms & Privacy modal reader triggers
  document.getElementById('link-signup-terms')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('terms');
  });
  document.getElementById('link-signup-privacy')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('privacy');
  });
  document.getElementById('link-cr-terms')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('terms');
  });
  document.getElementById('link-cr-privacy')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('privacy');
  });
  document.getElementById('link-footer-terms')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('terms');
  });
  document.getElementById('link-footer-privacy')?.addEventListener('click', (e) => {
    e.preventDefault();
    openTermsReader('privacy');
  });
}

/* ── Password Strength ── */
function updatePasswordStrength(pw, barPrefix, labelId) {
  const bars = [1,2,3,4].map(i => document.getElementById(barPrefix + '-' + i));
  const label = document.getElementById(labelId);
  if (!bars[0] || !label) return;

  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  const levels = ['', 'weak', 'medium', 'medium', 'strong'];
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  bars.forEach((bar, i) => {
    bar.className = 'pw-strength__bar';
    if (i < score) bar.classList.add('pw-strength__bar--' + levels[score]);
  });
  label.textContent = pw.length ? labels[score] : '';
}

/* ── Show / Clear field error ── */
function showError(id, msg) {
  const wrap = document.getElementById('wrap-' + id);
  const err  = document.getElementById('err-' + id);
  wrap?.classList.add('lf-field__wrap--error');
  if (err) { err.textContent = msg; err.classList.add('lf-field__error--visible'); }
}

function clearFieldError(id) {
  const wrap = document.getElementById('wrap-' + id);
  const err  = document.getElementById('err-' + id);
  wrap?.classList.remove('lf-field__wrap--error');
  if (err) { err.textContent = ''; err.classList.remove('lf-field__error--visible'); }
}

/* ── Show generic login error without turning textboxes red ── */
function showLoginError(msg = 'Invalid credentials.') {
  const form = document.getElementById('login-form');
  let alertBox = document.getElementById('login-status-alert');
  if (!alertBox && form) {
    alertBox = document.createElement('div');
    alertBox.id = 'login-status-alert';
    form.insertBefore(alertBox, form.firstChild);
  }
  if (alertBox) {
    alertBox.style.cssText = 'background:rgba(239, 68, 68, 0.08);border:1.5px solid rgba(239, 68, 68, 0.25);border-radius:10px;padding:12px 16px;margin-bottom:18px;display:flex;align-items:center;gap:10px;color:#DC2626;font-size:0.85rem;line-height:1.4;';
    alertBox.innerHTML = `<span style="flex-shrink:0;display:inline-flex;align-items:center;">${icon('alert-triangle', 18)}</span><span style="font-weight:500;">${escapeHtml(msg)}</span>`;
  }
}

function clearErrors() {
  document.querySelectorAll('.lf-field__wrap--error').forEach(el => el.classList.remove('lf-field__wrap--error'));
  document.querySelectorAll('.lf-field__error--visible').forEach(el => {
    el.textContent = '';
    el.classList.remove('lf-field__error--visible');
  });
  const alertBox = document.getElementById('login-status-alert');
  if (alertBox) {
    alertBox.style.display = 'none';
    alertBox.innerHTML = '';
  }
}

/* ── Toast notification ── */
function showToast(msg) {
  const existing = document.querySelector('.lp-toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = 'lp-toast';
  toast.textContent = msg;
  toast.style.cssText = `
    position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%);
    background:var(--bg-elevated);border:1px solid var(--border-default);
    color:var(--text-primary);padding:12px 20px;border-radius:16px;
    font-size:0.825rem;font-weight:500;box-shadow:var(--shadow-lg);
    animation:lp-enter 0.35s ease both;z-index:9999;white-space:normal;
    max-width:calc(100vw - 32px);text-align:center;
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2800);
}

/* ── Company Registration Submit ── */
async function handleCompanySubmit(e) {
  e.preventDefault();
  clearErrors();

  const company  = document.getElementById('cr-company')?.value.trim() || '';
  const industry = document.getElementById('cr-industry')?.value || '';
  const location = document.getElementById('cr-location')?.value.trim() || '';
  const contact  = document.getElementById('cr-contact')?.value.trim() || '';
  const phone    = document.getElementById('cr-phone')?.value.trim() || '';
  const email    = document.getElementById('cr-email')?.value.trim() || '';
  const password = document.getElementById('cr-password')?.value || '';
  const confirm  = document.getElementById('cr-confirm')?.value || '';

  let valid = true;
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!company)                        { showError('cr-company',  'Company name is required.'); valid = false; }
  if (!industry)                       { showError('cr-industry', 'Please select an industry.'); valid = false; }
  if (!contact)                        { showError('cr-contact',  'Contact person is required.'); valid = false; }
  if (!email || !emailRe.test(email))  { showError('cr-email',    'Please enter a valid email address.'); valid = false; }
  if (!password || password.length < 8){ showError('cr-password', 'Password must be at least 8 characters.'); valid = false; }
  if (password && confirm !== password){ showError('cr-confirm',  'Passwords do not match.'); valid = false; }

  const termsChk = document.getElementById('cr-terms-chk');
  if (!termsChk?.checked) {
    showError('cr-terms', 'You must read and agree to the Terms of Service and Privacy Policy.');
    valid = false;
  }

  if (!valid) return;

  const btn = document.getElementById('cr-submit');
  const lbl = document.getElementById('cr-submit-label');
  btn.disabled = true;
  lbl.innerHTML = '<span class="login-spinner"></span> Registering…';

  const serverErr = document.getElementById('cr-server-error');
  serverErr.style.display = 'none';

  try {
    const res = await fetch('http://localhost:8000/api/auth/register/company', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        company_name:          company,
        industry,
        location:              location || undefined,
        contact_person:        contact,
        phone:                 phone || undefined,
        email,
        password,
        password_confirmation: confirm,
        terms_accepted:        true,
      }),
    });
    const data = await res.json();

    if (!res.ok) {
      // Show field-level or server error
      const errors = data.errors || {};
      let shown = false;
      if (errors.email)         { showError('cr-email',    errors.email[0]); shown = true; }
      if (errors.company_name)  { showError('cr-company',  errors.company_name[0]); shown = true; }
      if (errors.password)      { showError('cr-password', errors.password[0]); shown = true; }
      if (!shown) {
        serverErr.textContent = data.message || 'Registration failed. Please try again.';
        serverErr.style.display = 'block';
      }
      btn.disabled = false;
      lbl.innerHTML = `${icon('building-2', 16)} Register Company`;
      return;
    }

    // Save user & token
    if (data.token) {
      localStorage.setItem('hireme_token', data.token);
    }
    localStorage.setItem('hireme_user', JSON.stringify(data.user));

    // Store info for success page
    sessionStorage.setItem('cr-success', JSON.stringify({
      company,
      email,
      emailSent: data.email_sent,
    }));

    // Show the success / confirmation view
    currentView = 'company-success';
    render();

  } catch {
    serverErr.textContent = 'Could not connect to server. Is the backend running?';
    serverErr.style.display = 'block';
    btn.disabled = false;
    lbl.innerHTML = `${icon('building-2', 16)} Register Company`;
  }
}

/* ── Standard Sign In / Sign Up Submit ── */
async function handleSubmit(e) {
  e.preventDefault();
  clearErrors();

  const email    = document.getElementById('email')?.value.trim() || '';
  const password = document.getElementById('password')?.value || '';

  let valid = true;
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (currentView === 'signup') {
    const firstName     = (document.getElementById('first-name')?.value || '').trim().replace(/\s+/g, ' ');
    const lastName      = (document.getElementById('last-name')?.value || '').trim().replace(/\s+/g, ' ');
    const middleInitial = normalizeMiddleInitial(document.getElementById('middle-name')?.value || '');
    const birthDate     = document.getElementById('birth-date')?.value || '';

    if (!firstName) {
      showError('first-name', 'Please enter your first name.');
      valid = false;
    }
    if (!lastName) {
      showError('last-name', 'Please enter your last name.');
      valid = false;
    }
    if (!birthDate) {
      showError('birth-date', 'Please enter your birthdate.');
      valid = false;
    }
    if (!email || !emailRe.test(email)) {
      showError('email', 'Please enter a valid email address.');
      valid = false;
    }
    if (!password || password.length < 8) {
      showError('password', 'Password must be at least 8 characters.');
      valid = false;
    }
    const termsChk = document.getElementById('signup-terms-chk');
    if (!termsChk?.checked) {
      showError('terms', 'You must read and agree to the Terms of Service and Privacy Policy.');
      valid = false;
    }
    if (!valid) return;

    const btn = document.getElementById('submit-btn');
    const lbl = document.getElementById('submit-label');
    btn.disabled = true;
    lbl.innerHTML = '<span class="login-spinner"></span> Please wait…';

    const fullName    = formatFullName(firstName, lastName, middleInitial);
    const suggestedId = generateChmsuStudentId({ firstName, lastName, middleInitial }, birthDate);

    // Store credentials temporarily — role + profile collected on onboarding
    sessionStorage.setItem('hireme-signup', JSON.stringify({
      name: fullName,
      first_name: firstName,
      last_name: lastName,
      middle_name: middleInitial,
      email,
      password,
      birth_date: birthDate,
      student_id: suggestedId,
      terms_accepted: true,
    }));
    window.location.href = './onboarding.html';
    return;
  }

  // ── Standard Sign-In ──
  // Do not highlight textboxes red or reveal whether email or password was wrong/missing
  if (!email || !password) {
    showLoginError('Invalid credentials.');
    return;
  }

  const btn = document.getElementById('submit-btn');
  const lbl = document.getElementById('submit-label');
  btn.disabled = true;
  lbl.innerHTML = '<span class="login-spinner"></span> Please wait…';

  // Sign-in: call real API
  try {
    const res = await fetch('http://localhost:8000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();

    if (!res.ok) {
      if (data.code === 'AUTH_PROVIDER_NO_PASSWORD') {
        const form = document.getElementById('login-form');
        let alertBox = document.getElementById('login-status-alert');
        if (!alertBox && form) {
          alertBox = document.createElement('div');
          alertBox.id = 'login-status-alert';
          form.insertBefore(alertBox, form.firstChild);
        }
        if (alertBox) {
          alertBox.style.cssText = `background:#EFF6FF;border:1.5px solid #3B82F6;border-radius:10px;padding:14px 16px;margin-bottom:18px;display:flex;align-items:flex-start;gap:12px;color:#1E40AF;font-size:0.83rem;line-height:1.5;`;
          alertBox.innerHTML = `<div style="display:inline-flex;flex-shrink:0;margin-top:1px;color:#2563EB;">${icon('info', 18)}</div><div><strong style="display:block;margin-bottom:2px;font-size:0.88rem;color:#1E3A8A;">Social Account Detected</strong>${escapeHtml(data.message)}</div>`;
        }
        btn.disabled = false;
        lbl.textContent = 'Sign In';
        return;
      }

      if (data.code === 'ACCOUNT_PENDING_APPROVAL' || data.code === 'ACCOUNT_REJECTED') {
        const isPending = data.code === 'ACCOUNT_PENDING_APPROVAL';
        const form = document.getElementById('login-form');
        let alertBox = document.getElementById('login-status-alert');
        if (!alertBox && form) {
          alertBox = document.createElement('div');
          alertBox.id = 'login-status-alert';
          form.insertBefore(alertBox, form.firstChild);
        }
        if (alertBox) {
          alertBox.style.cssText = `background:${isPending ? '#FEF3C7' : '#FEE2E2'};border:1.5px solid ${isPending ? '#F59E0B' : '#EF4444'};border-radius:10px;padding:14px 16px;margin-bottom:18px;display:flex;align-items:flex-start;gap:12px;color:${isPending ? '#92400E' : '#991B1B'};font-size:0.83rem;line-height:1.5;`;
          alertBox.innerHTML = `<div style="display:inline-flex;flex-shrink:0;margin-top:1px;color:${isPending ? '#D97706' : '#DC2626'};">${isPending ? icon('hourglass', 18) : icon('alert-triangle', 18)}</div><div><strong style="display:block;margin-bottom:2px;font-size:0.88rem;color:${isPending ? '#78350F' : '#7F1D1D'};">${isPending ? 'Account Approval Pending' : 'Account Registration Notice'}</strong>${escapeHtml(data.message)}</div>`;
        }
        btn.disabled = false;
        lbl.textContent = 'Sign In';
        return;
      }

      // Generic login error: never highlight textboxes red, always state "Invalid credentials."
      showLoginError('Invalid credentials.');
      btn.disabled = false;
      lbl.textContent = 'Sign In';
      return;
    }

    if (data.token) {
      localStorage.setItem('hireme_token', data.token);
    }
    localStorage.setItem('hireme_user', JSON.stringify(data.user));

    if (data.user?.must_change_password) {
      window.location.href = './onboarding.html?mode=temporary-password';
      return;
    }

    const destinations = {
      student:    '/main/',
      graduate:   '/jobseeker/',
      jobseeker:  '/jobseeker/',
      company:    '/company/',
      supervisor: '/supervisors/',
      admin:      '/admin/',
      cier:       '/cier/',
    };
    window.location.href = destinations[data.user.role] || '/main/';
  } catch {
    showLoginError('Could not connect to server. Please verify the backend is running.');
    btn.disabled = false;
    lbl.textContent = 'Sign In';
  }
}

/* ── Forgot Password Submit ── */
async function handleForgotSubmit(e) {
  e.preventDefault();
  clearErrors();

  const emailInput = document.getElementById('forgot-email');
  const email = emailInput?.value.trim().toLowerCase() || '';
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !emailRe.test(email)) {
    showError('forgot-email', 'Please enter a valid email address.');
    emailInput?.focus();
    return;
  }

  const btn = document.getElementById('forgot-submit-btn');
  const lbl = document.getElementById('forgot-submit-label');
  btn.disabled = true;
  lbl.innerHTML = '<span class="login-spinner"></span> Sending link…';

  try {
    const res = await fetch('http://localhost:8000/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ email }),
    });

    const data = await res.json();

    if (!res.ok) {
      if (res.status === 404) {
        showError('forgot-email', data.message || 'No account found with this email address. Please check your spelling.');
      } else if (res.status === 429) {
        showError('forgot-email', 'Too many requests. Please wait a minute before requesting another reset email.');
      } else {
        showError('forgot-email', data.message || 'Unable to send reset email. Please try again.');
      }
      btn.disabled = false;
      lbl.textContent = 'Send Reset Link';
      emailInput?.focus();
      return;
    }

    resetRequestedEmail = email;
    currentView = 'forgot-success';
    render();
    startResendTimer();
  } catch (err) {
    showError('forgot-email', 'Could not connect to server. Please check your connection.');
    btn.disabled = false;
    lbl.textContent = 'Send Reset Link';
  }
}

/* ── Resend Reset Email ── */
async function handleForgotResend() {
  if (!resetRequestedEmail) return;

  const btn = document.getElementById('btn-resend-forgot');
  const lbl = document.getElementById('resend-forgot-label');
  if (!btn || btn.disabled) return;

  btn.disabled = true;
  lbl.innerHTML = '<span class="login-spinner"></span> Resending…';

  try {
    const res = await fetch('http://localhost:8000/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ email: resetRequestedEmail }),
    });

    const data = await res.json();

    if (!res.ok) {
      showToast(data.message || 'Failed to resend reset email.');
      btn.disabled = false;
      lbl.textContent = 'Resend Reset Link';
      return;
    }

    showToast('If an account exists for this email, a new reset link has been sent.');
    startResendTimer();
  } catch {
    showToast('Could not connect to server.');
    btn.disabled = false;
    lbl.textContent = 'Resend Reset Link';
  }
}

/* ── Resend Countdown Timer ── */
function startResendTimer() {
  resendSeconds = 60;
  if (resendTimer) clearInterval(resendTimer);

  const btn = document.getElementById('btn-resend-forgot');
  const lbl = document.getElementById('resend-forgot-label');
  if (!btn || !lbl) return;

  btn.disabled = true;
  lbl.textContent = `Resend in ${resendSeconds}s`;

  resendTimer = setInterval(() => {
    resendSeconds--;
    const currentBtn = document.getElementById('btn-resend-forgot');
    const currentLbl = document.getElementById('resend-forgot-label');
    if (!currentBtn || !currentLbl) {
      clearInterval(resendTimer);
      return;
    }

    if (resendSeconds <= 0) {
      clearInterval(resendTimer);
      currentBtn.disabled = false;
      currentLbl.textContent = 'Resend Reset Link';
    } else {
      currentLbl.textContent = `Resend in ${resendSeconds}s`;
    }
  }, 1000);
}

/* ── Social Login Handler ── */
async function handleSocialLogin(provider) {
  const btn = document.getElementById(provider + '-btn');
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="login-spinner"></span> Connecting…';
  }

  try {
    const res = await fetch(`http://localhost:8000/api/auth/${provider}/url`, {
      headers: { 'Accept': 'application/json' },
    });
    const data = await res.json();

    if (!res.ok || !data.configured) {
      const providerTitle = provider === 'google' ? 'Google' : 'LinkedIn';
      showToast(data.message || `${providerTitle} OAuth is not yet configured. Please set your Client ID in server environment.`);
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }
      return;
    }

    if (data.url) {
      window.location.href = data.url;
    } else {
      window.location.href = `http://localhost:8000/api/auth/${provider}/redirect`;
    }
  } catch (err) {
    // If API check fails, fallback to direct redirect
    window.location.href = `http://localhost:8000/api/auth/${provider}/redirect`;
  }
}

/* ── Check Incoming OAuth Token / Error ── */
async function checkOAuthCallback() {
  const oauthToken = urlParams.get('oauth_token');
  const oauthError = urlParams.get('oauth_error');

  if (oauthError) {
    showToast(decodeURIComponent(oauthError));
    history.replaceState(null, '', window.location.pathname);
    return;
  }

  if (oauthToken) {
    localStorage.setItem('hireme_token', oauthToken);
    history.replaceState(null, '', window.location.pathname);

    try {
      showToast('Authenticating with social account…');
      const res = await fetch('http://localhost:8000/api/auth/me', {
        credentials: 'include',
        headers: {
          'Authorization': `Bearer ${oauthToken}`,
          'Accept': 'application/json',
        },
      });
      const data = await res.json();
      const user = data.data || data.user;

      if (user) {
        localStorage.setItem('hireme_user', JSON.stringify(user));
        if (user.role === 'student' && (!user.onboarding_completed || urlParams.get('new_account') === '1')) {
          window.location.href = `./onboarding.html?oauth_token=${encodeURIComponent(oauthToken)}`;
          return;
        }
        const destinations = {
          student:    '/main/',
          graduate:   '/jobseeker/',
          jobseeker:  '/jobseeker/',
          company:    '/company/',
          supervisor: '/supervisors/',
          admin:      '/admin/',
          cier:       '/cier/',
        };
        window.location.href = destinations[user.role] || '/main/';
        return;
      }
    } catch (err) {
      console.error('[OAuth] Failed to hydrate session:', err);
      history.replaceState(null, '', window.location.pathname);
    }
  }
}

/* ── Init ── */
render();
checkOAuthCallback();
