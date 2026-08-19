/* hotels.js - Hotel search & listing with filters. */

renderNav();

const params = new URLSearchParams(window.location.search);
const cityEl = document.getElementById('city');
const minPriceEl = document.getElementById('minPrice');
const maxPriceEl = document.getElementById('maxPrice');
const starEl = document.getElementById('starRating');
const grid = document.getElementById('hotelsGrid');

// Prefill from URL
if (params.get('city')) cityEl.value = params.get('city');
if (params.get('minPrice')) minPriceEl.value = params.get('minPrice');
if (params.get('maxPrice')) maxPriceEl.value = params.get('maxPrice');
if (params.get('starRating')) starEl.value = params.get('starRating');

// City datalist
(async function loadCities() {
  try {
    const data = await api.get('/hotels');
    const cities = [...new Set(data.hotels.map((h) => h.city))].sort();
    document.getElementById('cityList').innerHTML = cities.map((c) => `<option value="${esc(c)}"></option>`).join('');
  } catch (_) { /* ignore */ }
})();

function hotelCard(h) {
  const rating = Number(h.avg_rating || 0);
  const q = new URLSearchParams();
  if (params.get('checkIn')) q.set('checkIn', params.get('checkIn'));
  if (params.get('checkOut')) q.set('checkOut', params.get('checkOut'));
  if (params.get('guests')) q.set('guests', params.get('guests'));
  q.set('hotel', h.hotel_id);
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
        <p class="card-desc">${esc((h.description || '').slice(0, 130))}</p>
        <div class="card-foot">
          <div>
            ${h.min_price ? `<span class="price">${formatCurrency(h.min_price)}</span> <small>/ night</small>` : '<small class="text-muted">No rooms</small>'}
          </div>
          <a class="btn btn-dark btn-sm" href="/room-details.html?${q.toString()}">View Rooms</a>
        </div>
      </div>
    </div>`;
}

async function loadHotels() {
  const q = new URLSearchParams();
  if (cityEl.value.trim()) q.set('city', cityEl.value.trim());
  if (minPriceEl.value) q.set('minPrice', minPriceEl.value);
  if (maxPriceEl.value) q.set('maxPrice', maxPriceEl.value);
  if (starEl.value) q.set('starRating', starEl.value);

  grid.innerHTML = '<div class="text-muted">Loading hotels…</div>';
  try {
    const data = await api.get(`/hotels?${q.toString()}`);
    document.getElementById('resultCount').textContent = `${data.count} hotel${data.count === 1 ? '' : 's'} found`;
    grid.innerHTML = data.hotels.length
      ? data.hotels.map(hotelCard).join('')
      : '<div class="empty-state"><p>No hotels match your filters. Try widening your search.</p></div>';
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p></div>`;
  }
}

document.getElementById('filterForm').addEventListener('submit', (e) => {
  e.preventDefault();
  loadHotels();
});

document.getElementById('clearBtn').addEventListener('click', () => {
  cityEl.value = '';
  minPriceEl.value = '';
  maxPriceEl.value = '';
  starEl.value = '';
  loadHotels();
});

loadHotels();
