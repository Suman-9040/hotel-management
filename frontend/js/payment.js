/* payment.js - Mock payment gateway page. */

renderNav();
const user = requireAuth();
if (!user) throw new Error('redirecting');

const bookingId = new URLSearchParams(window.location.search).get('booking');
if (!bookingId) window.location.href = '/customer-dashboard.html';

let booking = null;
let method = 'Card';

const methodFields = {
  Card: `
    <div class="field"><label>Card number</label><input type="text" placeholder="4242 4242 4242 4242" maxlength="19" /></div>
    <div class="field"><label>Expiry</label><input type="text" placeholder="MM / YY" maxlength="7" /></div>
    <div class="field"><label>CVV</label><input type="password" placeholder="123" maxlength="4" /></div>
    <div class="field"><label>Name on card</label><input type="text" placeholder="Cardholder name" /></div>`,
  UPI: `
    <div class="field"><label>UPI ID</label><input type="text" placeholder="yourname@upi" /></div>`,
  NetBanking: `
    <div class="field"><label>Select bank</label>
      <select>
        <option>HDFC Bank</option>
        <option>ICICI Bank</option>
        <option>State Bank of India</option>
        <option>Axis Bank</option>
      </select>
    </div>`,
};

function renderMethodFields() {
  document.getElementById('methodFields').innerHTML = methodFields[method];
  document.querySelectorAll('.pay-method').forEach((el) => {
    el.classList.toggle('selected', el.dataset.method === method);
  });
}

document.getElementById('payMethods').addEventListener('click', (e) => {
  const el = e.target.closest('.pay-method');
  if (!el) return;
  method = el.dataset.method;
  renderMethodFields();
});

async function init() {
  try {
    const data = await api.get(`/bookings/${bookingId}`);
    booking = data.booking;
    document.getElementById('summaryContent').innerHTML = `
      <div class="row"><span class="label">Booking #</span><span>${booking.booking_id}</span></div>
      <div class="row"><span class="label">Hotel</span><span>${esc(booking.hotel_name)}</span></div>
      <div class="row"><span class="label">Room</span><span>${esc(booking.room_type)} ${esc(booking.room_number)}</span></div>
      <div class="row"><span class="label">Dates</span><span>${formatDate(booking.check_in_date)} → ${formatDate(booking.check_out_date)}</span></div>
      <div class="row"><span class="label">Status</span><span>${statusBadge(booking.status)}</span></div>
      <div class="row total"><span class="label">Amount</span><span>${formatCurrency(booking.total_amount)}</span></div>`;

    if (booking.status !== 'Pending') {
      document.getElementById('alertBox').innerHTML = alertBox(`This booking is ${booking.status.toLowerCase()} and cannot be paid again.`, 'info');
      document.getElementById('payBtn').disabled = true;
    }
    renderMethodFields();
  } catch (err) {
    document.getElementById('summaryContent').innerHTML = '';
    document.getElementById('alertBox').innerHTML = alertBox(err.message);
  }
}

document.getElementById('payBtn').addEventListener('click', async (e) => {
  const btn = e.target;
  const alertBoxEl = document.getElementById('alertBox');
  if (!booking || booking.status !== 'Pending') return;

  btn.disabled = true;
  btn.textContent = 'Processing payment…';
  alertBoxEl.innerHTML = '';

  const outcome = document.getElementById('simulateFail').checked ? 'failed' : 'success';
  try {
    const data = await api.post('/payments', {
      booking_id: Number(bookingId),
      payment_method: method,
      outcome,
    });
    if (data.payment.payment_status === 'Success') {
      alertBoxEl.innerHTML = alertBox(`Payment successful (Ref: ${data.payment.transaction_ref}). Booking confirmed!`, 'success');
      showToast('Payment successful. Booking confirmed!', 'success');
      setTimeout(() => window.location.href = '/customer-dashboard.html', 1200);
    } else {
      alertBoxEl.innerHTML = alertBox('Payment failed. No money was charged. You can try again.', 'error');
      showToast('Payment failed. Try again.', 'error');
      btn.disabled = false;
      btn.textContent = 'Pay Now';
    }
  } catch (err) {
    alertBoxEl.innerHTML = alertBox(err.message);
    btn.disabled = false;
    btn.textContent = 'Pay Now';
  }
});

init();
