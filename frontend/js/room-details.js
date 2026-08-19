/* room-details.js - Hotel detail page: availability check, room cards, reviews. */

renderNav();

const params = new URLSearchParams(window.location.search);
const hotelId = params.get('hotel');
const checkInEl = document.getElementById('checkIn');
const checkOutEl = document.getElementById('checkOut');
const guestsEl = document.getElementById('guests');
const roomsGrid = document.getElementById('roomsGrid');

if (!hotelId) {
  window.location.href = '/hotels.html';
}

const today = todayStr();
checkInEl.min = today;
checkOutEl.min = today;

if (params.get('checkIn')) checkInEl.value = params.get('checkIn');
if (params.get('checkOut')) checkOutEl.value = params.get('checkOut');
if (params.get('guests')) guestsEl.value = params.get('guests');

let state = {
  hotel: null,
  rooms: [],
  availableRoomIds: new Set(),
  datesChosen: false,
};

checkInEl.addEventListener('change', () => {
  if (checkOutEl.value && checkInEl.value >= checkOutEl.value) {
    checkOutEl.value = '';
  }
  checkOutEl.min = checkInEl.value;
});

async function loadHotel() {
  try {
    const data = await api.get(`/hotels/${hotelId}`);
    state.hotel = data.hotel;
    state.rooms = data.rooms;
    renderHeader(data.hotel);
    renderRooms();
    loadReviews();
    // Auto-run availability when dates were passed in the URL (e.g. from hotel search).
    if (checkInEl.value && checkOutEl.value) {
      checkAvailability();
    }
  } catch (err) {
    document.getElementById('hotelHeader').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

function renderHeader(h) {
  const img = h.image_url
    ? `<img src="${esc(h.image_url)}" alt="${esc(h.name)}" style="height:260px;width:100%;object-fit:cover;" onerror="onImgError(this)" />`
    : '';
  document.getElementById('hotelHeader').innerHTML = `
    <div class="card">
      ${img}
      <div class="card-body">
        <div class="justify-between">
          <h1 class="mb-0">${esc(h.name)}</h1>
          <span class="rating-badge">${starsHtml(h.avg_rating)} ${h.avg_rating} (${h.review_count})</span>
        </div>
        <div class="card-meta mb-1">
          <span>${'★'.repeat(h.star_rating)}${'☆'.repeat(5 - h.star_rating)} · ${esc(h.city)}</span>
        </div>
        <p>${esc(h.address || '')}</p>
        <p class="text-muted">${esc(h.description || '')}</p>
      </div>
    </div>`;
}

function roomCard(room) {
  const avail = state.availableRoomIds.has(room.room_id);
  const unavailable = state.datesChosen && !avail;
  const disabled = room.status === 'Maintenance' || unavailable;
  const subLabel = room.status === 'Maintenance'
    ? '<span class="badge badge-maintenance">Maintenance</span>'
    : state.datesChosen
      ? (avail ? '<span class="badge badge-available">Available</span>' : '<span class="badge badge-cancelled">Unavailable</span>')
      : '<span class="badge badge-active">Open</span>';

  return `
    <div class="card room-option ${disabled ? 'disabled' : ''}" data-room="${room.room_id}">
      <div class="card-img" style="height:150px;">
        <img src="${esc(room.image_url || '')}" alt="${esc(room.room_type)} room" loading="lazy" onerror="onImgError(this)" />
      </div>
      <div class="card-body">
        <div class="justify-between mb-0">
          <div class="room-type">${esc(room.room_type)} · Room ${esc(room.room_number)}</div>
          ${subLabel}
        </div>
        <div class="card-meta">Sleeps ${room.capacity} · <span class="price">${formatCurrency(room.price_per_night)}</span> <small>/ night</small></div>
        <div class="card-foot">
          <button class="btn btn-dark btn-sm book-btn" data-room="${room.room_id}" ${disabled ? 'disabled' : ''}>
            Book This Room
          </button>
        </div>
      </div>
    </div>`;
}

function renderRooms() {
  document.getElementById('roomCount').textContent = `${state.rooms.length} room${state.rooms.length === 1 ? '' : 's'} in this hotel`;
  roomsGrid.innerHTML = state.rooms.length
    ? state.rooms.map(roomCard).join('')
    : '<div class="empty-state"><p>No rooms configured for this hotel yet.</p></div>';
}

async function checkAvailability() {
  const checkIn = checkInEl.value;
  const checkOut = checkOutEl.value;
  const msg = document.getElementById('availMsg');

  if (!checkIn || !checkOut) {
    msg.innerHTML = alertBox('Please select both check-in and check-out dates.', 'error');
    return;
  }
  if (checkOut <= checkIn) {
    msg.innerHTML = alertBox('Check-out must be after check-in.', 'error');
    return;
  }

  msg.innerHTML = '<div class="text-muted">Checking availability…</div>';
  try {
    const data = await api.get(`/rooms/availability?hotelId=${hotelId}&checkIn=${checkIn}&checkOut=${checkOut}`);
    state.availableRoomIds = new Set(data.rooms.map((r) => r.room_id));
    state.datesChosen = true;
    const nights = nightsBetween(checkIn, checkOut);
    msg.innerHTML = `<div class="alert alert-success">${data.rooms.length} room${data.rooms.length === 1 ? '' : 's'} available for ${nights} night${nights === 1 ? '' : 's'} (${formatDate(checkIn)} to ${formatDate(checkOut)}).</div>`;
    renderRooms();
  } catch (err) {
    msg.innerHTML = alertBox(err.message);
  }
}

document.getElementById('checkBtn').addEventListener('click', checkAvailability);

roomsGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.book-btn');
  if (!btn) return;
  const roomId = btn.dataset.room;
  const checkIn = checkInEl.value;
  const checkOut = checkOutEl.value;
  if (!state.datesChosen) {
    checkAvailability();
    return;
  }
  if (!checkIn || !checkOut) {
    document.getElementById('availMsg').innerHTML = alertBox('Select dates first.', 'error');
    return;
  }
  const q = new URLSearchParams({ hotel: hotelId, room: roomId, checkIn, checkOut, guests: guestsEl.value });
  window.location.href = `/booking.html?${q.toString()}`;
});

async function loadReviews() {
  try {
    const data = await api.get(`/hotels/${hotelId}/reviews`);
    document.getElementById('reviewSummary').textContent =
      data.review_count > 0 ? `${data.review_count} review${data.review_count === 1 ? '' : 's'} · average ${data.avg_rating}/5` : 'Be the first to review!';
    const list = document.getElementById('reviewsList');
    if (!data.reviews.length) {
      list.innerHTML = '<div class="text-muted">No reviews yet.</div>';
      return;
    }
    list.innerHTML = data.reviews.map((r) => `
      <div class="review-item">
        <div class="review-head">
          ${starsHtml(r.rating)}
          <span class="reviewer">${esc(r.reviewer_name)}</span>
          <span class="review-date">${formatDate(r.created_at)}</span>
        </div>
        ${r.comment ? `<p class="review-comment mb-0">${esc(r.comment)}</p>` : ''}
      </div>`).join('');
  } catch (_) { /* ignore */ }
}

loadHotel();
