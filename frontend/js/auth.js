/* auth.js - Login & register page logic. */

renderNav();

// If already logged in, bounce to the right dashboard.
if (getUser()) {
  window.location.href = getUser().role === 'admin' ? '/admin-dashboard.html' : '/customer-dashboard.html';
}

function showError(message) {
  document.getElementById('alertBox').innerHTML = alertBox(message, 'error');
}

function setLoading(btn, loading) {
  btn.disabled = loading;
  btn.textContent = loading ? 'Please wait…' : btn.dataset.original;
}

const page = window.location.pathname;

if (page.includes('login')) {
  const form = document.getElementById('loginForm');
  const btn = document.getElementById('loginBtn');
  btn.dataset.original = 'Login';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (!email || !password) return showError('Please fill in both email and password.');
    setLoading(btn, true);
    try {
      const data = await api.post('/auth/login', { email, password });
      setSession(data.token, data.user);
      showToast(`Welcome back, ${data.user.name}!`, 'success');
      const redirect = new URLSearchParams(window.location.search).get('redirect');
      setTimeout(() => {
        window.location.href = redirect || (data.user.role === 'admin' ? '/admin-dashboard.html' : '/customer-dashboard.html');
      }, 500);
    } catch (err) {
      showError(err.message);
      setLoading(btn, false);
    }
  });
} else if (page.includes('register')) {
  const form = document.getElementById('registerForm');
  const btn = document.getElementById('registerBtn');
  btn.dataset.original = 'Create Account';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirmPassword').value;

    if (name.length < 2) return showError('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('Please enter a valid email address.');
    if (password.length < 8) return showError('Password must be at least 8 characters.');
    if (password !== confirm) return showError('Passwords do not match.');

    setLoading(btn, true);
    try {
      const data = await api.post('/auth/register', { name, email, phone, password });
      setSession(data.token, data.user);
      showToast('Account created. Welcome to HotelManager!', 'success');
      setTimeout(() => window.location.href = '/customer-dashboard.html', 600);
    } catch (err) {
      showError(err.message);
      setLoading(btn, false);
    }
  });
}
