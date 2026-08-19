/* reports.js - Admin reports: revenue, occupancy, bookings-by-status, top hotels. */

renderNav();
requireRole('admin');

const fromEl = document.getElementById('fromDate');
const toEl = document.getElementById('toDate');
const content = document.getElementById('reportContent');

// Default range: last 90 days
(function setDefaults() {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 90);
  fromEl.value = from.toISOString().slice(0, 10);
  toEl.value = to.toISOString().slice(0, 10);
})();

async function loadReport() {
  content.innerHTML = '<div class="text-muted">Loading report…</div>';
  try {
    const data = await api.get(`/reports/overview?from=${fromEl.value}&to=${toEl.value}`);
    render(data);
  } catch (err) {
    content.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

function barChart(title, rows, valueKey, labelKey, format) {
  const max = Math.max(1, ...rows.map((r) => Number(r[valueKey]) || 0));
  return `
    <div class="card" style="padding:20px;">
      <h3 class="mt-0">${esc(title)}</h3>
      ${rows.length ? `
      <div class="chart-list">
        ${rows.map((r) => {
          const val = Number(r[valueKey]) || 0;
          const pct = Math.max(2, Math.round((val / max) * 100));
          return `
            <div class="chart-row">
              <span title="${esc(r[labelKey])}">${esc(r[labelKey])}</span>
              <div class="chart-track"><div class="chart-fill" style="width:${pct}%;"></div></div>
              <span class="chart-val">${format ? format(val) : val}</span>
            </div>`;
        }).join('')}
      </div>` : '<div class="text-muted">No data in this period.</div>'}
    </div>`;
}

function render(data) {
  const totalBookings = data.bookings_by_status.reduce((s, b) => s + b.count, 0);
  const overallOccupancy = data.occupancy.length
    ? Math.round((data.occupancy.reduce((s, o) => s + o.booked_room_nights, 0) /
        Math.max(1, data.occupancy.reduce((s, o) => s + o.total_room_nights, 0))) * 100)
    : 0;

  content.innerHTML = `
    <div class="stat-cards">
      <div class="stat-card"><div class="stat-label">Total Revenue</div><div class="stat-value">${formatCurrency(data.revenue.total_revenue)}</div></div>
      <div class="stat-card"><div class="stat-label">Bookings</div><div class="stat-value">${totalBookings}</div></div>
      <div class="stat-card"><div class="stat-label">Avg Occupancy</div><div class="stat-value">${overallOccupancy}%</div></div>
      <div class="stat-card"><div class="stat-label">Hotels</div><div class="stat-value">${data.occupancy.length}</div></div>
    </div>

    <div class="grid grid-2 mb-3">
      ${barChart('Revenue by Hotel', data.revenue.by_hotel, 'revenue', 'hotel_name', formatCurrency)}
      ${barChart('Occupancy Rate by Hotel', data.occupancy, 'occupancy_rate', 'hotel_name', (v) => v + '%')}
    </div>

    <div class="grid grid-2">
      <div class="card" style="padding:20px;">
        <h3 class="mt-0">Bookings by Status</h3>
        ${data.bookings_by_status.length ? `
        <div class="chart-list">
          ${data.bookings_by_status.map((b) => `
            <div class="chart-row">
              ${statusBadge(b.status)}
              <div class="chart-track"><div class="chart-fill" style="width:${Math.max(2, (b.count / Math.max(1, totalBookings)) * 100)}%;"></div></div>
              <span class="chart-val">${b.count}</span>
            </div>`).join('')}
        </div>` : '<div class="text-muted">No bookings in this period.</div>'}
      </div>

      <div class="card" style="padding:20px;">
        <h3 class="mt-0">Top-Rated Hotels</h3>
        ${data.top_rated_hotels.length ? `
        <div class="chart-list">
          ${data.top_rated_hotels.map((h) => `
            <div class="chart-row">
              <span>${esc(h.hotel_name)}</span>
              <span class="rating-badge" style="justify-self:start;">${starsHtml(h.avg_rating)} ${h.avg_rating}/5</span>
              <span class="chart-val">${h.review_count} review${h.review_count === 1 ? '' : 's'}</span>
            </div>`).join('')}
        </div>` : '<div class="text-muted">No reviews yet.</div>'}
      </div>
    </div>`;
}

document.getElementById('applyBtn').addEventListener('click', loadReport);
loadReport();
