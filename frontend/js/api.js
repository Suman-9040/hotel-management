/* api.js - Core API client and session management. */

const API_BASE = '/api';
const TOKEN_KEY = 'hms_token';
const USER_KEY = 'hms_user';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || null;
  } catch (_) {
    return null;
  }
}

function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function logout() {
  clearSession();
  window.location.href = '/login.html';
}

/** Redirect to login if not authenticated; returns the user object or null. */
function requireAuth() {
  const user = getUser();
  if (!user || !getToken()) {
    const redirect = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/login.html?redirect=${redirect}`;
    return null;
  }
  return user;
}

/** Like requireAuth but also enforces a role. */
function requireRole(role) {
  const user = requireAuth();
  if (!user) return null;
  if (user.role !== role) {
    window.location.href = user.role === 'admin' ? '/admin-dashboard.html' : '/customer-dashboard.html';
    return null;
  }
  return user;
}

/**
 * Wrapper around fetch that injects the JWT, parses JSON, and throws
 * structured errors. On 401 it clears the session and bounces to login.
 */
async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(API_BASE + path, { ...options, headers });
  } catch (_) {
    throw new Error('Network error. Please check your connection.');
  }

  let data = null;
  try { data = await res.json(); } catch (_) { /* non-JSON body */ }

  if (!res.ok) {
    const msg = (data && data.message) || `Request failed (${res.status})`;
    if (res.status === 401 && path !== '/auth/login') {
      clearSession();
      window.location.href = '/login.html';
    }
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** Convenience helpers. */
const api = {
  get: (path) => apiFetch(path),
  post: (path, body) => apiFetch(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => apiFetch(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: (path) => apiFetch(path, { method: 'DELETE' }),
};
