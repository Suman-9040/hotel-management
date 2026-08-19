/* home.js - Home page: quick search + featured hotels. */

renderNav();

const today = todayStr();
const inEl = document.getElementById('checkIn');
const outEl = document.getElementById('checkOut');
inEl.min = today;
outEl.min = today;
inEl.value = plusDaysStr(1);
outEl.value = plusDaysStr(3);

inEl.addEventListener('change', () => {
  if (outEl.value && inEl.value >= outEl.value) {
    outEl.value = plusDaysStr(nightsBetween(today, inEl.value) + 1);
  }
});

// Collect the list of cities for the datalist
(async function loadCities() {
  try {
    const data = await api.get('/hotels');
    const cities = [...new Set(data.hotels.map((h) => h.city))].sort();
    document.getElementById('cityList').innerHTML = cities.map((c) => `<option value="${esc(c)}"></option>`).join('');
  } catch (_) { /* ignore */ }
})();

function hotelCard(h) {
  const rating = Number(h.avg_rating || 0);
  return `
    <div class="card">
      <div class="card-img">
        <img src="${esc(h.image_url || '')}" alt="${esc(h.name)}" loading="lazy" onerror="onImgError(this)" />
        <span class="badge-star">${h.star_rating}.0 star${h.star_rating > 1 ? 's' : ''}</span>
      </div>
      <div class="card-body">
        <h3>${esc(h.name)}</h3>
        <div class="card-meta">
          <span>${esc(h.city)}</span>
          ${rating > 0 ? `<span class="rating-badge">${starsHtml(rating)} ${rating} (${h.review_count})</span>` : '<span class="text-muted">No reviews yet</span>'}
        </div>
        <p class="card-desc">${esc((h.description || '').slice(0, 120))}</p>
        <div class="card-foot">
          <div>
            ${h.min_price ? `<span class="price">${formatCurrency(h.min_price)}</span> <small>/ night</small>` : '<small class="text-muted">No rooms</small>'}
          </div>
          <a class="btn btn-dark btn-sm" href="/hotels.html?hotel=${h.hotel_id}">View Rooms</a>
        </div>
      </div>
    </div>`;
}

(async function loadFeatured() {
  const grid = document.getElementById('featuredGrid');
  try {
    const data = await api.get('/hotels');
    const hotels = data.hotels.slice(0, 6);
    grid.innerHTML = hotels.length
      ? hotels.map(hotelCard).join('')
      : '<div class="empty-state"><p>No hotels available yet.</p></div>';
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p></div>`;
  }
})();

document.getElementById('quickSearchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const city = encodeURIComponent(document.getElementById('city').value.trim());
  const checkIn = inEl.value;
  const checkOut = outEl.value;
  const guests = document.getElementById('guests').value;
  const params = new URLSearchParams();
  if (city) params.set('city', city);
  if (checkIn) params.set('checkIn', checkIn);
  if (checkOut) params.set('checkOut', checkOut);
  if (guests) params.set('guests', guests);
  window.location.href = `/hotels.html?${params.toString()}`;
});
