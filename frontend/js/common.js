/* common.js - Shared UI helpers: navbar, toast, formatting, modal. */

/** Escape user-provided strings before inserting into HTML. */
function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Format a number as INR (₹). */
function formatCurrency(value) {
  const n = Number(value || 0);
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Format an ISO date as DD Mon YYYY. */
function formatDate(value) {
  if (!value) return '—';
  const d = new Date(String(value).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Format a rating value as filled stars. */
function starsHtml(rating) {
  const r = Number(rating || 0);
  let out = '';
  for (let i = 1; i <= 5; i++) out += i <= Math.round(r) ? '★' : '☆';
  return `<span class="stars">${out}</span>`;
}

/** Map booking status to a badge class. */
function statusBadge(status) {
  return `<span class="badge badge-${String(status || '').toLowerCase()}">${esc(status)}</span>`;
}

/** Show a toast notification. */
function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.4s';
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 400);
  }, 3200);
}

/** Open a modal with a title and body HTML. Returns the backdrop element. */
function openModal(title, bodyHtml) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal">
      <h3>${esc(title)}</h3>
      ${bodyHtml}
    </div>`;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
  document.body.appendChild(backdrop);
  return backdrop;
}

/** Close an open modal. */
function closeModal(backdrop) {
  if (backdrop) backdrop.remove();
}

/** Inline error box. */
function alertBox(message, type = 'error') {
  return `<div class="alert alert-${type}">${esc(message)}</div>`;
}

/** Render the shared navbar into the <header id="navbar"> element. */
function renderNav() {
  const navEl = document.getElementById('navbar');
  if (!navEl) return;
  const user = getUser();
  const current = window.location.pathname;

  const isActive = (p) => (current.startsWith(p) ? ' class="active"' : '');

  let links = '';
  links += `<a href="/index.html"${isActive('/index')}>Home</a>`;
  links += `<a href="/hotels.html"${isActive('/hotels')}>Hotels</a>`;

  let right = '';
  if (user) {
    if (user.role === 'admin') {
      links += `<a href="/admin-dashboard.html"${isActive('/admin-dashboard')}>Admin</a>`;
      links += `<a href="/reports.html"${isActive('/reports')}>Reports</a>`;
    } else {
      links += `<a href="/customer-dashboard.html"${isActive('/customer-dashboard')}>My Bookings</a>`;
    }
    right = `
      <div class="nav-user">
        <span class="avatar">${esc((user.name || 'U').charAt(0).toUpperCase())}</span>
        <span>${esc(user.name)}</span>
      </div>
      <button class="btn-link-nav" onclick="logout()">Logout</button>`;
  } else {
    right = `
      <a href="/login.html"${isActive('/login')}><button class="btn-link-nav" type="button">Login</button></a>
      <a href="/register.html"><button class="btn btn-primary btn-sm" type="button">Sign Up</button></a>`;
  }

  navEl.innerHTML = `
    <div class="navbar-inner">
      <a class="brand" href="/index.html">
        <span class="brand-icon">H</span> HotelManager
      </a>
      <nav class="nav-links">${links}</nav>
      <div class="nav-spacer"></div>
      ${right}
    </div>`;
}

/** Today's date as YYYY-MM-DD (local). */
function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Date N days from today as YYYY-MM-DD. */
function plusDaysStr(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Number of nights between two YYYY-MM-DD dates. */
function nightsBetween(a, b) {
  const da = new Date(a + 'T00:00:00Z');
  const db = new Date(b + 'T00:00:00Z');
  return Math.round((db - da) / 86400000);
}

/** Fallback image for broken hotel/room photos. */
function onImgError(el) {
  el.onerror = null;
  el.src = 'https://picsum.photos/seed/fallback/800/500';
}
