/**
 * Payment routes: mock payment gateway.
 *
 * POST /api/payments  body: { booking_id, payment_method, outcome? }
 *   - `outcome` is optional: "success" (default) or "failed", used to simulate
 *     the mock gateway result deterministically for testing.
 *   - On success the booking moves Pending -> Confirmed and the room is marked Booked.
 *   - Only the booking owner or an admin may pay for a booking.
 */
const express = require('express');
const { body, validationResult } = require('express-validator');
const crypto = require('crypto');

const { query, transaction } = require('../config/db');
const auth = require('../middleware/auth');
const { ACTIVE_BOOKING_STATUSES, refreshRoomStatus } = require('../utils');

const router = express.Router();

const handleValidation = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
    return true;
  }
  return false;
};

const paymentValidation = [
  body('booking_id').isInt({ min: 1 }).withMessage('booking_id is required'),
  body('payment_method').isIn(['Card', 'UPI', 'NetBanking']).withMessage('payment_method must be Card, UPI or NetBanking'),
  body('outcome')
    .optional()
    .isIn(['success', 'failed'])
    .withMessage('outcome must be "success" or "failed"'),
];

router.post('/', auth(), paymentValidation, async (req, res) => {
  if (handleValidation(req, res)) return;

  const bookingId = Number(req.body.booking_id);
  const paymentMethod = req.body.payment_method;
  const outcome = req.body.outcome === 'failed' ? 'failed' : 'success';

  try {
    const bookingRows = await query(
      `SELECT b.*, r.hotel_id
         FROM bookings b
         JOIN rooms r ON r.room_id = b.room_id
        WHERE b.booking_id = ?`,
      [bookingId]
    );
    if (bookingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    const booking = bookingRows[0];

    // Only the owner or an admin can pay.
    if (req.user.role !== 'admin' && Number(booking.user_id) !== Number(req.user.user_id)) {
      return res.status(403).json({ success: false, message: 'You cannot pay for this booking.' });
    }
    if (booking.status !== 'Pending') {
      return res.status(409).json({
        success: false,
        message: `Payment is only accepted for pending bookings (current status: ${booking.status}).`,
      });
    }

    const transactionRef = `TXN-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const payment = await transaction(async (exec) => {
      const insert = await exec(
        `INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_ref, paid_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          bookingId,
          Number(booking.total_amount),
          paymentMethod,
          outcome === 'success' ? 'Success' : 'Failed',
          transactionRef,
          outcome === 'success' ? new Date() : null,
        ]
      );

      if (outcome === 'success') {
        await exec(`UPDATE bookings SET status = 'Confirmed' WHERE booking_id = ?`, [bookingId]);
        await refreshRoomStatus(exec, booking.room_id);
      }
      return { payment_id: insert.insertId };
    });

    return res.json({
      success: true,
      message: outcome === 'success'
        ? 'Payment successful. Booking confirmed.'
        : 'Payment failed. Your booking remains pending; you can retry.',
      payment: {
        payment_id: payment.payment_id,
        booking_id: bookingId,
        amount: Number(booking.total_amount),
        payment_method: paymentMethod,
        payment_status: outcome === 'success' ? 'Success' : 'Failed',
        transaction_ref: transactionRef,
      },
      booking_status: outcome === 'success' ? 'Confirmed' : 'Pending',
    });
  } catch (err) {
    console.error('Payment error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
