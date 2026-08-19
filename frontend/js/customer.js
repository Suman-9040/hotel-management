/* customer.js - Customer dashboard: my bookings, cancel, pay, review. */

renderNav();
const user = requireRole('customer');
if (!user) throw new Error('redirecting');

document.getElementById('userName').textContent = user.name;

let bookings = [];

async function loadBookings() {
  const wrap = document.getElementById('bookingsWrap');
  try {
    const data = await api.get('/bookings/my');
    bookings = data.bookings;
    renderBookings();
    renderReviewSection();
  } catch (err) {
    wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  }
}

function bookingRow(b) {
  const canCancel = ['Pending', 'Confirmed'].includes(b.status);
  const canPay = b.status === 'Pending';
  const canReview = b.status === 'CheckedOut';

  let actions = '';
  if (canPay) {
    actions += `<a class="btn btn-primary btn-sm" href="/payment.html?booking=${b.booking_id}">Pay</a>`;
  }
  if (canCancel) {
    actions += `<button class="btn btn-danger btn-sm cancel-btn" data-id="${b.booking_id}">Cancel</button>`;
  }
  if (canReview) {
    actions += `<button class="btn btn-dark btn-sm review-btn" data-id="${b.booking_id}" data-hotel="${b.hotel_id}" data-hotelname="${esc(b.hotel_name)}">Review</button>`;
  }
  if (!actions) actions = '—';

  return `
    <tr>
      <td><strong>#${b.booking_id}</strong><br /><span class="text-muted">${formatDate(b.created_at)}</span></td>
      <td>${esc(b.hotel_name)}<br /><span class="text-muted">${esc(b.room_type)} ${esc(b.room_number)}</span></td>
      <td>${formatDate(b.check_in_date)} → ${formatDate(b.check_out_date)}</td>
      <td>${formatCurrency(b.total_amount)}</td>
      <td>${statusBadge(b.status)}</td>
      <td><div class="tbl-actions">${actions}</div></td>
    </tr>`;
}

function renderBookings() {
  const wrap = document.getElementById('bookingsWrap');
  if (!bookings.length) {
    wrap.innerHTML = `<div class="empty-state"><p>You have no bookings yet.</p><a class="btn btn-dark" href="/hotels.html">Browse hotels</a></div>`;
    return;
  }
  wrap.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Booking</th><th>Hotel / Room</th><th>Dates</th><th>Total</th><th>Status</th><th>Actions</th>
          </tr>
        </thead>
        <tbody>${bookings.map(bookingRow).join('')}</tbody>
      </table>
    </div>`;
}

// --- Cancel booking ----------------------------------------------------------
async function cancelBooking(bookingId) {
  if (!confirm('Cancel this booking? This cannot be undone.')) return;
  try {
    await api.put(`/bookings/${bookingId}/cancel`);
    showToast('Booking cancelled. The room has been freed.', 'success');
    loadBookings();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

document.getElementById('bookingsWrap').addEventListener('click', (e) => {
  const cancelBtn = e.target.closest('.cancel-btn');
  if (cancelBtn) return cancelBooking(cancelBtn.dataset.id);
  const reviewBtn = e.target.closest('.review-btn');
  if (reviewBtn) return openReviewModal(reviewBtn.dataset.hotel, reviewBtn.dataset.hotelname);
});

// --- Reviews ------------------------------------------------------------------
function renderReviewSection() {
  const wrap = document.getElementById('reviewWrap');
  const checkedOut = bookings.filter((b) => b.status === 'CheckedOut');
  const seen = new Set();
  const eligible = checkedOut.filter((b) => {
    if (seen.has(b.hotel_id)) return false;
    seen.add(b.hotel_id);
    return true;
  });

  if (!eligible.length) {
    wrap.innerHTML = '<div class="text-muted">You can review a hotel after a completed (checked-out) stay.</div>';
    return;
  }
  wrap.innerHTML = eligible.map((h) => `
    <div class="form-card mb-2" data-review-hotel="${h.hotel_id}">
      <h3 class="mb-1">${esc(h.hotel_name)}</h3>
      <div class="field mb-1">
        <label>Rating</label>
        <div class="stars-select" style="display:flex; gap:6px; font-size:1.6rem;">
          ${[1,2,3,4,5].map((s) => `<span class="star-opt" data-star="${s}" style="cursor:pointer; color:#d1d5db;">★</span>`).join('')}
        </div>
      </div>
      <div class="field mb-2">
        <label for="reviewComment-${h.hotel_id}">Your review</label>
        <textarea id="reviewComment-${h.hotel_id}" placeholder="How was your stay?"></textarea>
      </div>
      <button class="btn btn-primary review-submit" data-hotel="${h.hotel_id}" disabled>Submit Review</button>
    </div>`).join('');

  wrap.querySelectorAll('.stars-select').forEach((sel) => {
    sel.dataset.selected = '';
    sel.addEventListener('click', (e) => {
      const star = e.target.closest('.star-opt');
      if (!star) return;
      const val = Number(star.dataset.star);
      sel.dataset.selected = val;
      sel.querySelectorAll('.star-opt').forEach((s) => {
        s.style.color = Number(s.dataset.star) <= val ? '#c9a227' : '#d1d5db';
      });
      const hotelId = sel.closest('[data-review-hotel]').dataset.reviewHotel;
      document.querySelector(`.review-submit[data-hotel="${hotelId}"]`).disabled = false;
    });
  });
}

function openReviewModal(hotelId, hotelName) {
  const backdrop = openModal(`Review ${hotelName}`, `
    <div class="field mb-1">
      <label>Rating</label>
      <div id="modalStars" style="display:flex; gap:6px; font-size:1.8rem;">
        ${[1,2,3,4,5].map((s) => `<span class="mstar" data-star="${s}" style="cursor:pointer; color:#d1d5db;">★</span>`).join('')}
      </div>
    </div>
    <div class="field mb-2">
      <label for="modalComment">Your review</label>
      <textarea id="modalComment" placeholder="How was your stay?"></textarea>
    </div>
    <div class="modal-actions">
      <button class="btn btn-outline" id="modalClose">Close</button>
      <button class="btn btn-primary" id="modalSubmit">Submit Review</button>
    </div>`);

  let selected = 0;
  backdrop.querySelector('#modalStars').addEventListener('click', (e) => {
    const star = e.target.closest('.mstar');
    if (!star) return;
    selected = Number(star.dataset.star);
    backdrop.querySelectorAll('.mstar').forEach((s) => {
      s.style.color = Number(s.dataset.star) <= selected ? '#c9a227' : '#d1d5db';
    });
  });
  backdrop.querySelector('#modalClose').addEventListener('click', () => closeModal(backdrop));
  backdrop.querySelector('#modalSubmit').addEventListener('click', async () => {
    if (selected < 1) return showToast('Please pick a star rating.', 'error');
    try {
      await api.post('/reviews', {
        hotel_id: Number(hotelId),
        rating: selected,
        comment: backdrop.querySelector('#modalComment').value.trim(),
      });
      closeModal(backdrop);
      showToast('Thank you for your review!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Delegate review submits (from the review section)
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.review-submit');
  if (!btn) return;
  const hotelId = btn.dataset.hotel;
  const card = document.querySelector(`[data-review-hotel="${hotelId}"]`);
  const rating = Number(card.querySelector('.stars-select').dataset.selected || 0);
  const comment = card.querySelector(`#reviewComment-${hotelId}`).value.trim();
  if (rating < 1) return showToast('Please pick a star rating.', 'error');
  try {
    await api.post('/reviews', { hotel_id: Number(hotelId), rating, comment });
    showToast('Thank you for your review!', 'success');
    btn.disabled = true;
    btn.textContent = 'Submitted';
  } catch (err) {
    showToast(err.message, 'error');
  }
});

loadBookings();
