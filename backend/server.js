/**
 * Hotel Management System - Express server.
 *
 * Serves:
 *   - /api/*  -> REST API (JWT protected)
 *   - /       -> static frontend (HTML/CSS/JS)
 */
require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');

const { testConnection } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const hotelRoutes = require('./routes/hotelRoutes');
const roomRoutes = require('./routes/roomRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const reportRoutes = require('./routes/reportRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const PORT = Number(process.env.PORT || 3000);

// --- Global middleware ------------------------------------------------------
app.use(express.json({ limit: '1mb' }));

// CORS: restrict to the configured frontend origin(s).
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  })
);

// --- Health check -----------------------------------------------------------
app.get('/api/health', async (_req, res) => {
  try {
    await testConnection();
    res.json({ success: true, message: 'Server is healthy', db: 'connected' });
  } catch (err) {
    res.status(503).json({ success: false, message: 'Database connection failed', db: 'disconnected' });
  }
});

// --- API routes --------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/hotels', hotelRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);

// 404 for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found.' });
});

// --- Static frontend ----------------------------------------------------------
const frontendDir = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendDir));

// SPA fallback: serve index.html for non-API GET routes.
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// --- Central error handler ----------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error.' });
});

// --- Boot -----------------------------------------------------------------------
const start = async () => {
  try {
    await testConnection();
    console.log('Connected to MySQL database.');
  } catch (err) {
    console.error('ERROR: Could not connect to MySQL:', err.message);
    console.error('Please make sure MySQL is running and .env is configured correctly.');
    process.exit(1);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hotel Management System running at http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });
};

start();
