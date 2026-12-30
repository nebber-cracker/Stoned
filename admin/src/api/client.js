/* ── API Client — Admin Portal ── */
import { mockData } from './mock-data.js';
import {
  getCached,
  setCache,
  hasCached,
  isFresh,
  invalidateCache,
  clearCache,
  hashData,
  isDataEqual,
} from './cache.js';

export {
  getCached,
  setCache,
  hasCached,
  isFresh,
  invalidateCache,
  clearCache,
  hashData,
  isDataEqual,
};

const isLocal = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const API_BASE = isLocal ? 'http://localhost:8000/api' : '/api';
const DELAY = 600;

export function storageUrl(path) {
  if (!path) return null;
  if (typeof path !== 'string') return null;
  if (path.startsWith('data:') || path.startsWith('blob:')) return path;
  let clean = path.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '')
                  .replace(/^https?:\/\/stoned\.onrender\.com/i, '');
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  const relative = clean.replace(/^\//, '');
  return relative.startsWith('storage/') ? `/${relative}` : `/storage/${relative}`;
}

function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/* ── Real API helpers ── */
export function getToken() {
  return localStorage.getItem('hireme_token');
}

let _redirecting = false;

function redirectToLogin() {
  if (_redirecting) return;
  _redirecting = true;
  clearCache();
  localStorage.removeItem('hireme_token');
  localStorage.removeItem('hireme_user');
  window.location.href = '../login/';
}

function invalidateForMutation(path) {
  if (!path) return;
  const cleanPath = path.split('?')[0];

  if (cleanPath.includes('/admin/companies')) {
    invalidateCache('/admin/companies');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
  } else if (cleanPath.includes('/admin/students')) {
    invalidateCache('/admin/students');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/alumni-analytics');
    invalidateCache('/admin/peo-analytics');
    invalidateCache('/admin/ojt');
    invalidateCache('/admin/sidebar');
  } else if (cleanPath.includes('/admin/alumni')) {
    invalidateCache('/admin/alumni-analytics');
    invalidateCache('/admin/peo-analytics');
    invalidateCache('/admin/students');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
  } else if (cleanPath.includes('/admin/supervisors')) {
    invalidateCache('/admin/supervisors');
    invalidateCache('/admin/ojt');
    invalidateCache('/admin/dashboard');
  } else if (cleanPath.includes('/admin/ojt-hour-settings')) {
    invalidateCache('/admin/ojt-hour-settings');
    invalidateCache('/admin/students');
    invalidateCache('/admin/ojt');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
  } else if (cleanPath.includes('/admin/ojt')) {
    invalidateCache('/admin/ojt');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
  } else if (cleanPath.includes('/admin/pull-out-requests')) {
    invalidateCache('/admin/pull-out-requests');
    invalidateCache('/admin/students');
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
    invalidateCache('/admin/ojt');
  } else if (cleanPath.includes('/admin/jobs')) {
    invalidateCache('/admin/jobs');
    invalidateCache('/admin/dashboard');
  } else {
    invalidateCache('/admin/dashboard');
    invalidateCache('/admin/sidebar');
    invalidateCache(cleanPath);
  }
}

export async function apiRequest(method, path, body = null) {
  if (_redirecting) return null; // ← stop any in-flight calls
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers, credentials: 'include' };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API_BASE}${path}`, opts);

  if (res.status === 401) {
    redirectToLogin();
    return null;
  }

  // If mutation was successful, invalidate corresponding caches
  if (method !== 'GET' && res.ok) {
    invalidateForMutation(path);
  }

  return res.json();
}

export const apiGet    = (path)       => apiRequest('GET',    path);
export const apiPost   = (path, body) => apiRequest('POST',   path, body);
export const apiPut    = (path, body) => apiRequest('PUT',    path, body);
export const apiPatch  = (path, body) => apiRequest('PATCH',  path, body);
export const apiDelete = (path)       => apiRequest('DELETE', path);

/**
 * Stale-While-Revalidate GET request.
 * - If cached: immediately returns cached data, then revalidates in the background.
 *   If the fresh data has changed, onUpdate(freshData) is invoked.
 * - If not cached or force=true: awaits the network request, caches result, and returns it.
 */
export async function apiGetCached(path, { onUpdate, force = false, ttl } = {}) {
  if (_redirecting) return null;

  const cached = !force ? getCached(path) : null;

  // Background or primary fetch
  const fetchPromise = (async () => {
    try {
      const fresh = await apiRequest('GET', path);
      if (!fresh) return null;

      const freshHash = hashData(fresh);
      const hasChanged = !cached || cached.hash !== freshHash;

      // Update cache
      setCache(path, fresh, ttl);

      // Notify caller if data has changed
      if (hasChanged && typeof onUpdate === 'function') {
        try {
          onUpdate(fresh, true);
        } catch (e) {
          console.error(`[apiGetCached onUpdate error] ${path}`, e);
        }
      }

      return fresh;
    } catch (err) {
      console.error(`[apiGetCached fetch error] ${path}`, err);
      return cached ? cached.data : null;
    }
  })();

  if (cached) {
    return cached.data;
  }

  return await fetchPromise;
}

/**
 * Revalidate an endpoint in background:
 * Checks if server response differs from cached data.
 * Returns { changed: boolean, data: freshData, oldData }
 */
export async function revalidateEndpoint(path) {
  if (_redirecting) return { changed: false, data: null };
  const oldCached = getCached(path);
  try {
    const freshData = await apiRequest('GET', path);
    if (!freshData) return { changed: false, data: null };

    const freshHash = hashData(freshData);
    const changed = !oldCached || oldCached.hash !== freshHash;

    setCache(path, freshData);

    return {
      changed,
      data: freshData,
      oldData: oldCached?.data ?? null,
    };
  } catch {
    return { changed: false, data: oldCached?.data ?? null };
  }
}

/* ── Multipart (file upload) ── */
export async function apiPostForm(path, formData) {
  if (_redirecting) return null;
  const token = getToken();
  const headers = { 'Accept': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers, body: formData, credentials: 'include' });
  if (res.status === 401) {
    redirectToLogin();
    return null;
  }

  if (res.ok) {
    invalidateForMutation(path);
  }

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}: ${res.statusText || 'Request timed out or failed'}`);
    }
    throw new Error('Server returned an invalid response format.');
  }

  if (!res.ok) {
    const errorMsg = data?.message || data?.error || `Server error (${res.status})`;
    const err = new Error(errorMsg);
    err.response = data;
    throw err;
  }

  return data;
}

export const apiUpload = apiPostForm;

/* ── Mock data fetch ── */
export async function apiFetch(endpoint, _opts = {}) {
  await delay(DELAY);
  const key = endpoint.replace(/^\//, '').replace(/\//g, '_');
  if (mockData[key] !== undefined) return clone(mockData[key]);
  console.warn('[api] unknown endpoint:', endpoint);
  return null;
}
