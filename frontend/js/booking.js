/* booking.js - Booking confirmation: live price calc, creates a Pending booking. */

renderNav();
const user = requireAuth();
if (!user) throw new Error('redirecting');

const params = new URLSearchParams(window.location.search);
const hotelId = params.get('hotel');
const roomId = params.get('room');
const checkIn = params.get('checkIn');
const checkOut = params.get('checkOut');
const guests = params.get('guests') || '2';

let hotel = null;
let room = null;
let total = 0;

async function init() {
  if (!hotelId || !roomId || !checkIn || !checkOut) {
    window.location.href = '/hotels.html';
    return;
  }
  try {
    const data = await api.get(`/hotels/${hotelId}`);
    hotel = data.hotel;
    room = data.rooms.find((r) => r.room_id === Number(roomId));
    if (!room) throw new Error('Room not found.');
    render();
  } catch (err) {
    document.getElementById('alertBox').innerHTML = alertBox(err.message);
  }
}

function render() {
  const nights = nightsBetween(checkIn, checkOut);
  total = nights * room.price_per_night;

  document.getElementById('summaryContent').innerHTML = `
    <div class="row"><span class="label">Hotel</span><span>${esc(hotel.name)}</span></div>
    <div class="row"><span class="label">Room</span><span>${esc(room.room_type)} ${esc(room.room_number)}</span></div>
    <div class="row"><span class="label">Check-in</span><span>${formatDate(checkIn)}</span></div>
    <div class="row"><span class="label">Check-out</span><span>${formatDate(checkOut)}</span></div>
    <div class="row"><span class="label">Nights</span><span>${nights}</span></div>
    <div class="row"><span class="label">Rate / night</span><span>${formatCurrency(room.price_per_night)}</span></div>
    <div class="row total"><span class="label">Total</span><span id="sumTotal">${formatCurrency(total)}</span></div>
  `;

  document.getElementById('bookingFields').innerHTML = `
    <form id="bookingForm">
      <div class="grid grid-2">
        <div class="field">
          <label>Guest name</label>
          <input value="${esc(user.name)}" disabled />
        </div>
        <div class="field">
          <label>Email</label>
          <input value="${esc(user.email)}" disabled />
        </div>
        <div class="field">
          <label for="checkIn">Check-in</label>
          <input type="date" id="checkIn" value="${esc(checkIn)}" min="${todayStr()}" required />
        </div>
        <div class="field">
          <label for="checkOut">Check-out</label>
          <input type="date" id="checkOut" value="${esc(checkOut)}" required />
        </div>
        <div class="field">
          <label for="guests">Guests</label>
          <select id="guests">
            <option value="1"${guests === '1' ? ' selected' : ''}>1 guest</option>
            <option value="2"${guests === '2' ? ' selected' : ''}>2 guests</option>
            <option value="3"${guests === '3' ? ' selected' : ''}>3 guests</option>
            <option value="4"${guests === '4' ? ' selected' : ''}>4+ guests</option>
          </select>
        </div>
      </div>
      <p class="text-muted mt-2 mb-2">You'll pay at the next step. Payment can only be made for the room once you confirm this booking.</p>
      <button type="submit" id="submitBtn" class="btn btn-primary btn-block">Proceed to Payment · ${formatCurrency(total)}</button>
    </form>`;

  const inEl = document.getElementById('checkIn');
  const outEl = document.getElementById('checkOut');
  inEl.addEventListener('change', () => {
    if (outEl.value && inEl.value >= outEl.value) outEl.value = '';
    outEl.min = inEl.value;
  });

  document.getElementById('bookingForm').addEventListener('submit', createBooking);
}

async function createBooking(e) {
  e.preventDefault();
  const inEl = document.getElementById('checkIn');
  const outEl = document.getElementById('checkOut');
  const alertBoxEl = document.getElementById('alertBox');
  alertBoxEl.innerHTML = '';

  if (!inEl.value || !outEl.value) {
    alertBoxEl.innerHTML = alertBox('Please select both dates.');
    return;
  }
  if (outEl.value <= inEl.value) {
    alertBoxEl.innerHTML = alertBox('Check-out must be after check-in.');
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Checking availability…';
  try {
    const data = await api.post('/bookings', {
      room_id: Number(roomId),
      check_in_date: inEl.value,
      check_out_date: outEl.value,
    });
    showToast('Booking created! Redirecting to payment…', 'success');
    window.location.href = `/payment.html?booking=${data.booking_id}`;
  } catch (err) {
    alertBoxEl.innerHTML = alertBox(err.message);
    btn.disabled = false;
    btn.textContent = 'Proceed to Payment';
  }
}

init();
