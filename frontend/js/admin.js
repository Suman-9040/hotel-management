/* admin.js - Admin dashboard: hotels, rooms, bookings, customers management. */

renderNav();
const user = requireRole('admin');
if (!user) throw new Error('redirecting');

let hotelsCache = [];
let activeHotelId = null;

// --- Tabs ---------------------------------------------------------------------
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add('active');
  });
});

// ==============================================================================
// HOTELS
// ==============================================================================
async function loadHotels() {
  const wrap = document.getElementById('hotelsWrap');
  try {
    const data = await api.get('/hotels');
    hotelsCache = data.hotels;
    populateRoomHotelSelect();
    renderHotels();
  } catch (err) {
    wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

function renderHotels() {
  const wrap = document.getElementById('hotelsWrap');
  if (!hotelsCache.length) {
    wrap.innerHTML = '<div class="empty-state"><p>No hotels yet.</p></div>';
    return;
  }
  wrap.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Hotel</th><th>City</th><th>Stars</th><th>Rooms</th><th>Rating</th><th>Actions</th></tr></thead>
        <tbody>${hotelsCache.map((h) => `
          <tr>
            <td><strong>${esc(h.name)}</strong><br /><span class="text-muted">${esc(h.address || '')}</span></td>
            <td>${esc(h.city)}</td>
            <td>${'★'.repeat(h.star_rating)}</td>
            <td>${h.room_count ?? '—'}</td>
            <td>${h.avg_rating ? `${h.avg_rating}/5` : '—'}</td>
            <td><div class="tbl-actions">
              <button class="btn btn-outline btn-sm edit-hotel" data-id="${h.hotel_id}">Edit</button>
              <button class="btn btn-danger btn-sm del-hotel" data-id="${h.hotel_id}">Delete</button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function hotelFormModal(h = null) {
  const isEdit = Boolean(h);
  const backdrop = openModal(isEdit ? 'Edit Hotel' : 'Add Hotel', `
    <form id="hotelForm">
      <div class="field mb-1"><label>Name *</label><input id="hf-name" required value="${esc(h?.name || '')}" /></div>
      <div class="field mb-1"><label>City *</label><input id="hf-city" required value="${esc(h?.city || '')}" /></div>
      <div class="field mb-1"><label>Address</label><input id="hf-address" value="${esc(h?.address || '')}" /></div>
      <div class="field mb-1"><label>Star rating</label>
        <select id="hf-stars">
          ${[1,2,3,4,5].map((s) => `<option value="${s}"${h?.star_rating === s ? ' selected' : ''}>${s} star${s > 1 ? 's' : ''}</option>`).join('')}
        </select>
      </div>
      <div class="field mb-1"><label>Image URL</label><input id="hf-image" type="url" value="${esc(h?.image_url || '')}" /></div>
      <div class="field mb-2"><label>Description</label><textarea id="hf-desc">${esc(h?.description || '')}</textarea></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Hotel'}</button>
      </div>
    </form>`);

  backdrop.querySelector('[data-close]').addEventListener('click', () => closeModal(backdrop));
  backdrop.querySelector('#hotelForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      name: backdrop.querySelector('#hf-name').value.trim(),
      city: backdrop.querySelector('#hf-city').value.trim(),
      address: backdrop.querySelector('#hf-address').value.trim() || null,
      star_rating: Number(backdrop.querySelector('#hf-stars').value),
      image_url: backdrop.querySelector('#hf-image').value.trim() || null,
      description: backdrop.querySelector('#hf-desc').value.trim() || null,
    };
    try {
      if (isEdit) await api.put(`/hotels/${h.hotel_id}`, body);
      else await api.post('/hotels', body);
      closeModal(backdrop);
      showToast(isEdit ? 'Hotel updated.' : 'Hotel created.', 'success');
      loadHotels();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

document.getElementById('addHotelBtn').addEventListener('click', () => hotelFormModal());

document.getElementById('hotelsWrap').addEventListener('click', (e) => {
  const edit = e.target.closest('.edit-hotel');
  if (edit) {
    const h = hotelsCache.find((x) => x.hotel_id === Number(edit.dataset.id));
    return hotelFormModal(h);
  }
  const del = e.target.closest('.del-hotel');
  if (del) {
    const h = hotelsCache.find((x) => x.hotel_id === Number(del.dataset.id));
    if (confirm(`Delete hotel "${h.name}"? This also removes its rooms and reviews.`)) {
      api.del(`/hotels/${h.hotel_id}`)
        .then(() => { showToast('Hotel deleted.', 'success'); loadHotels(); })
        .catch((err) => showToast(err.message, 'error'));
    }
  }
});

// ==============================================================================
// ROOMS
// ==============================================================================
function populateRoomHotelSelect() {
  const sel = document.getElementById('roomHotelSelect');
  sel.innerHTML = `<option value="">Select a hotel</option>` + hotelsCache.map((h) =>
    `<option value="${h.hotel_id}">${esc(h.name)}</option>`).join('');
}

document.getElementById('roomHotelSelect').addEventListener('change', (e) => {
  activeHotelId = e.target.value ? Number(e.target.value) : null;
  if (activeHotelId) loadRooms(activeHotelId);
  else document.getElementById('roomsWrap').innerHTML = '<div class="text-muted">Select a hotel to see its rooms.</div>';
});

async function loadRooms(hotelId) {
  const wrap = document.getElementById('roomsWrap');
  wrap.innerHTML = '<div class="text-muted">Loading rooms…</div>';
  try {
    const data = await api.get(`/hotels/${hotelId}/rooms`);
    const hotel = hotelsCache.find((h) => h.hotel_id === hotelId);
    wrap.innerHTML = `
      <div class="mb-2"><strong>${esc(hotel ? hotel.name : '')}</strong> — ${data.rooms.length} room${data.rooms.length === 1 ? '' : 's'}</div>
      ${data.rooms.length ? `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Room</th><th>Type</th><th>Rate / night</th><th>Capacity</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${data.rooms.map((r) => `
            <tr>
              <td><strong>${esc(r.room_number)}</strong></td>
              <td>${esc(r.room_type)}</td>
              <td>${formatCurrency(r.price_per_night)}</td>
              <td>${r.capacity}</td>
              <td>${statusBadge(r.status)}</td>
              <td><div class="tbl-actions">
                <button class="btn btn-outline btn-sm edit-room" data-id="${r.room_id}">Edit</button>
                <button class="btn btn-danger btn-sm del-room" data-id="${r.room_id}">Delete</button>
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>` : '<div class="text-muted">No rooms in this hotel yet.</div>'}`;
  } catch (err) {
    wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

async function getRoom(roomId) {
  const data = await api.get(`/hotels/${activeHotelId}/rooms`);
  return data.rooms.find((r) => r.room_id === Number(roomId));
}

function roomFormModal(r = null) {
  const isEdit = Boolean(r);
  const backdrop = openModal(isEdit ? 'Edit Room' : 'Add Room', `
    <form id="roomForm">
      <div class="field mb-1"><label>Room number *</label><input id="rf-number" required value="${esc(r?.room_number || '')}" /></div>
      <div class="field mb-1"><label>Room type</label>
        <select id="rf-type">
          ${['Single','Double','Deluxe','Suite'].map((t) => `<option${r?.room_type === t ? ' selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <div class="grid grid-2">
        <div class="field mb-1"><label>Price / night *</label><input id="rf-price" type="number" min="1" step="1" required value="${r?.price_per_night ?? ''}" /></div>
        <div class="field mb-1"><label>Capacity *</label><input id="rf-capacity" type="number" min="1" max="10" required value="${r?.capacity ?? 1}" /></div>
      </div>
      <div class="field mb-1"><label>Status</label>
        <select id="rf-status">
          ${['Available','Maintenance'].map((s) => `<option${r?.status === s ? ' selected' : ''}>${s}</option>`).join('')}
          ${r?.status === 'Booked' ? '<option selected>Booked</option>' : ''}
        </select>
      </div>
      <div class="field mb-2"><label>Image URL</label><input id="rf-image" type="url" value="${esc(r?.image_url || '')}" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Room'}</button>
      </div>
    </form>`);

  backdrop.querySelector('[data-close]').addEventListener('click', () => closeModal(backdrop));
  backdrop.querySelector('#roomForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      room_number: backdrop.querySelector('#rf-number').value.trim(),
      room_type: backdrop.querySelector('#rf-type').value,
      price_per_night: Number(backdrop.querySelector('#rf-price').value),
      capacity: Number(backdrop.querySelector('#rf-capacity').value),
      status: backdrop.querySelector('#rf-status').value,
      image_url: backdrop.querySelector('#rf-image').value.trim() || null,
    };
    try {
      if (isEdit) await api.put(`/rooms/${r.room_id}`, body);
      else await api.post(`/hotels/${activeHotelId}/rooms`, body);
      closeModal(backdrop);
      showToast(isEdit ? 'Room updated.' : 'Room created.', 'success');
      loadRooms(activeHotelId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

document.getElementById('addRoomBtn').addEventListener('click', () => {
  if (!activeHotelId) return showToast('Select a hotel first.', 'error');
  roomFormModal();
});

document.getElementById('roomsWrap').addEventListener('click', async (e) => {
  const edit = e.target.closest('.edit-room');
  if (edit) {
    const r = await getRoom(edit.dataset.id);
    return roomFormModal(r);
  }
  const del = e.target.closest('.del-room');
  if (del) {
    if (confirm('Delete this room?')) {
      api.del(`/rooms/${del.dataset.id}`)
        .then(() => { showToast('Room deleted.', 'success'); loadRooms(activeHotelId); })
        .catch((err) => showToast(err.message, 'error'));
    }
  }
});

// ==============================================================================
// BOOKINGS
// ==============================================================================
async function loadBookings() {
  const wrap = document.getElementById('bookingsWrap');
  wrap.innerHTML = '<div class="text-muted">Loading bookings…</div>';
  const q = new URLSearchParams();
  const status = document.getElementById('bookingStatus').value;
  const search = document.getElementById('bookingSearch').value.trim();
  if (status) q.set('status', status);
  if (search) q.set('q', search);

  try {
    const data = await api.get(`/bookings?${q.toString()}`);
    const bookings = data.bookings;
    if (!bookings.length) {
      wrap.innerHTML = '<div class="empty-state"><p>No bookings found.</p></div>';
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Guest</th><th>Hotel / Room</th><th>Dates</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${bookings.map((b) => {
            const actions = [];
            if (b.status === 'Pending') actions.push(`<button class="btn btn-dark btn-sm b-confirm" data-id="${b.booking_id}">Confirm</button>`);
            if (b.status === 'Confirmed') actions.push(`<button class="btn btn-dark btn-sm b-checkin" data-id="${b.booking_id}">Check In</button>`);
            if (b.status === 'CheckedIn') actions.push(`<button class="btn btn-dark btn-sm b-checkout" data-id="${b.booking_id}">Check Out</button>`);
            if (['Pending', 'Confirmed'].includes(b.status)) actions.push(`<button class="btn btn-danger btn-sm b-cancel" data-id="${b.booking_id}">Cancel</button>`);
            return `
            <tr>
              <td>#${b.booking_id}</td>
              <td>${esc(b.customer_name)}<br /><span class="text-muted">${esc(b.customer_email)}</span></td>
              <td>${esc(b.hotel_name)}<br /><span class="text-muted">${esc(b.room_type)} ${esc(b.room_number)}</span></td>
              <td>${formatDate(b.check_in_date)} → ${formatDate(b.check_out_date)}</td>
              <td>${formatCurrency(b.total_amount)}</td>
              <td>${statusBadge(b.status)}</td>
              <td><div class="tbl-actions">${actions.join('')}</div></td>
            </tr>`;
          }).join('')}
          </tbody>
        </table>
      </div>`;
  } catch (err) {
    wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

document.getElementById('filterBookingsBtn').addEventListener('click', loadBookings);
document.getElementById('bookingStatus').addEventListener('change', loadBookings);
document.getElementById('bookingSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadBookings(); });

document.getElementById('bookingsWrap').addEventListener('click', (e) => {
  const action = ['b-confirm', 'b-checkin', 'b-checkout', 'b-cancel'].find((c) => e.target.closest(`.${c}`));
  if (!action) return;
  const id = e.target.closest(`.${action}`).dataset.id;
  const map = {
    'b-confirm': { path: 'confirm', msg: 'Booking confirmed.' },
    'b-checkin': { path: 'checkin', msg: 'Guest checked in.' },
    'b-checkout': { path: 'checkout', msg: 'Guest checked out.' },
    'b-cancel': { path: 'cancel', msg: 'Booking cancelled.' },
  };
  if (action === 'b-cancel' && !confirm('Cancel this booking?')) return;
  api.put(`/bookings/${id}/${map[action].path}`)
    .then(() => { showToast(map[action].msg, 'success'); loadBookings(); })
    .catch((err) => showToast(err.message, 'error'));
});

// ==============================================================================
// CUSTOMERS
// ==============================================================================
async function loadCustomers() {
  const wrap = document.getElementById('customersWrap');
  const q = document.getElementById('customerSearch').value.trim();
  wrap.innerHTML = '<div class="text-muted">Loading customers…</div>';
  try {
    const data = await api.get(`/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    const customers = data.customers;
    if (!customers.length) {
      wrap.innerHTML = '<div class="empty-state"><p>No customers found.</p></div>';
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${customers.map((c) => `
            <tr>
              <td><strong>${esc(c.name)}</strong></td>
              <td>${esc(c.email)}</td>
              <td>${esc(c.phone || '—')}</td>
              <td>${formatDate(c.created_at)}</td>
              <td>${c.is_active ? '<span class="badge badge-active">Active</span>' : '<span class="badge badge-inactive">Deactivated</span>'}</td>
              <td><div class="tbl-actions">
                <button class="btn btn-outline btn-sm edit-customer" data-id="${c.user_id}">Edit</button>
                ${c.is_active
                  ? `<button class="btn btn-danger btn-sm toggle-customer" data-id="${c.user_id}" data-active="0">Deactivate</button>`
                  : `<button class="btn btn-dark btn-sm toggle-customer" data-id="${c.user_id}" data-active="1">Activate</button>`}
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } catch (err) {
    wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

document.getElementById('searchCustomersBtn').addEventListener('click', loadCustomers);
document.getElementById('customerSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadCustomers(); });

function customerModal(c) {
  const backdrop = openModal('Edit Customer', `
    <form id="customerForm">
      <div class="field mb-1"><label>Name *</label><input id="cf-name" required value="${esc(c.name)}" /></div>
      <div class="field mb-1"><label>Email *</label><input id="cf-email" type="email" required value="${esc(c.email)}" /></div>
      <div class="field mb-1"><label>Phone</label><input id="cf-phone" value="${esc(c.phone || '')}" /></div>
      <div class="field mb-2"><label>New password (leave blank to keep)</label><input id="cf-pass" type="password" placeholder="Min 8 characters" minlength="8" /></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">Save Changes</button>
      </div>
    </form>`);
  backdrop.querySelector('[data-close]').addEventListener('click', () => closeModal(backdrop));
  backdrop.querySelector('#customerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      name: backdrop.querySelector('#cf-name').value.trim(),
      email: backdrop.querySelector('#cf-email').value.trim(),
      phone: backdrop.querySelector('#cf-phone').value.trim() || null,
    };
    const pass = backdrop.querySelector('#cf-pass').value;
    if (pass) body.password = pass;
    try {
      await api.put(`/admin/customers/${c.user_id}`, body);
      closeModal(backdrop);
      showToast('Customer updated.', 'success');
      loadCustomers();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

document.getElementById('customersWrap').addEventListener('click', async (e) => {
  const edit = e.target.closest('.edit-customer');
  if (edit) {
    const data = await api.get('/admin/customers');
    const c = data.customers.find((x) => x.user_id === Number(edit.dataset.id));
    return customerModal(c);
  }
  const toggle = e.target.closest('.toggle-customer');
  if (toggle) {
    const id = toggle.dataset.id;
    const active = toggle.dataset.active;
    api.put(`/admin/customers/${id}/${active === '1' ? 'activate' : 'deactivate'}`)
      .then(() => { showToast(active === '1' ? 'Customer reactivated.' : 'Customer deactivated.', 'success'); loadCustomers(); })
      .catch((err) => showToast(err.message, 'error'));
  }
});

// --- Init ----------------------------------------------------------------------
loadHotels();
loadBookings();
loadCustomers();
