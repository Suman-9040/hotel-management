/**
 * Booking routes: create, list, cancel, confirm, check-in, check-out.
 */
const express = require('express');
const { body, param, query: queryValidator, validationResult } = require('express-validator');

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

const validateDateRange = (checkIn, checkOut) => {
  const inDate = new Date(checkIn + 'T00:00:00Z');
  const outDate = new Date(checkOut + 'T00:00:00Z');
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) return { ok: false, message: 'Invalid dates.' };
  if (inDate < today) return { ok: false, message: 'Check-in date cannot be in the past.' };
  if (outDate <= inDate) return { ok: false, message: 'Check-out date must be after check-in date.' };
  return { ok: true };
};

const nightsBetween = (checkIn, checkOut) => {
  const inDate = new Date(checkIn + 'T00:00:00Z');
  const outDate = new Date(checkOut + 'T00:00:00Z');
  return Math.round((outDate - inDate) / 86400000);
};

/** Shared booking SELECT (joins room + hotel + user). */
const bookingSelect = `
  SELECT b.booking_id, b.user_id, b.room_id, b.check_in_date, b.check_out_date,
         b.status, b.total_amount, b.created_at,
         r.room_number, r.room_type, r.price_per_night, r.hotel_id, r.image_url AS room_image_url,
         h.name AS hotel_name, h.city AS hotel_city, h.image_url AS hotel_image_url,
         u.name AS customer_name, u.email AS customer_email
    FROM bookings b
    JOIN rooms  r ON r.room_id = b.room_id
    JOIN hotels h ON h.hotel_id = r.hotel_id
    JOIN users  u ON u.user_id = b.user_id`;

const getBooking = async (bookingId, userId = null) => {
  const rows = await query(
    `${bookingSelect} WHERE b.booking_id = ?`,
    [bookingId]
  );
  if (rows.length === 0) return null;
  const b = rows[0];
  if (userId !== null && Number(b.user_id) !== Number(userId)) return null;
  return { ...b, total_amount: Number(b.total_amount), price_per_night: Number(b.price_per_night) };
};

// ---------------------------------------------------------------------------
// POST /api/bookings  ->  create a Pending booking (authenticated customer)
// ---------------------------------------------------------------------------
router.post(
  '/',
  auth(),
  [
    body('room_id').isInt({ min: 1 }).withMessage('room_id is required'),
    body('check_in_date').isISO8601().withMessage('check_in_date must be a valid date'),
    body('check_out_date').isISO8601().withMessage('check_out_date must be a valid date'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const roomId = Number(req.body.room_id);
    const checkIn = req.body.check_in_date;
    const checkOut = req.body.check_out_date;

    const range = validateDateRange(checkIn, checkOut);
    if (!range.ok) return res.status(400).json({ success: false, message: range.message });

    try {
      const roomRows = await query(
        'SELECT * FROM rooms WHERE room_id = ?',
        [roomId]
      );
      if (roomRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Room not found.' });
      }
      const room = roomRows[0];
      if (room.status === 'Maintenance') {
        return res.status(409).json({ success: false, message: 'This room is under maintenance and cannot be booked.' });
      }

      // Atomic availability check + insert (prevents double booking races).
      const booking = await transaction(async (exec) => {
        const placeholders = ACTIVE_BOOKING_STATUSES.map(() => '?').join(',');
        const overlaps = await exec(
          `SELECT booking_id FROM bookings
            WHERE room_id = ?
              AND status IN (${placeholders})
              AND check_in_date  < ?
              AND check_out_date > ?`,
          [roomId, ...ACTIVE_BOOKING_STATUSES, checkOut, checkIn]
        );
        if (overlaps.length > 0) {
          const err = new Error('Room is unavailable for the selected dates.');
          err.statusCode = 409;
          throw err;
        }

        const nights = nightsBetween(checkIn, checkOut);
        const totalAmount = nights * Number(room.price_per_night);

        const insert = await exec(
          `INSERT INTO bookings (user_id, room_id, check_in_date, check_out_date, status, total_amount)
           VALUES (?, ?, ?, ?, 'Pending', ?)`,
          [req.user.user_id, roomId, checkIn, checkOut, totalAmount]
        );
        await refreshRoomStatus(exec, roomId);
        return { booking_id: insert.insertId, nights, total_amount: totalAmount };
      });

      return res.status(201).json({
        success: true,
        message: 'Booking created. Please complete payment to confirm.',
        ...booking,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error('Create booking error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/bookings/my  ->  current customer's bookings
// ---------------------------------------------------------------------------
router.get('/my', auth(), async (req, res) => {
  try {
    const rows = await query(`${bookingSelect} WHERE b.user_id = ? ORDER BY b.created_at DESC`, [
      req.user.user_id,
    ]);
    return res.json({
      success: true,
      bookings: rows.map((b) => ({ ...b, total_amount: Number(b.total_amount), price_per_night: Number(b.price_per_night) })),
    });
  } catch (err) {
    console.error('My bookings error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/bookings  ->  admin list with optional filters (status, hotelId, q)
// ---------------------------------------------------------------------------
router.get('/', auth(['admin']), async (req, res) => {
  const { status, hotelId, q } = req.query;
  const conditions = [];
  const params = [];

  if (status && ACTIVE_BOOKING_STATUSES.concat(['CheckedOut', 'Cancelled']).includes(status)) {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (hotelId) {
    conditions.push('h.hotel_id = ?');
    params.push(Number(hotelId));
  }
  if (q) {
    conditions.push('(h.name LIKE ? OR u.name LIKE ? OR u.email LIKE ?)');
    const like = `%${String(q).replace(/[%_]/g, '\\$&')}%`;
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const rows = await query(`${bookingSelect} ${where} ORDER BY b.created_at DESC`, params);
    return res.json({
      success: true,
      bookings: rows.map((b) => ({ ...b, total_amount: Number(b.total_amount), price_per_night: Number(b.price_per_night) })),
    });
  } catch (err) {
    console.error('Admin bookings error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/bookings/:id  ->  booking detail (owner or admin)
// ---------------------------------------------------------------------------
router.get('/:id', auth(), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  try {
    const booking = await getBooking(Number(req.params.id), req.user.role === 'admin' ? null : req.user.user_id);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    return res.json({ success: true, booking });
  } catch (err) {
    console.error('Booking detail error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/bookings/:id/cancel  ->  customer (owner) or admin
// Blocks cancellation once the guest has checked in.
// ---------------------------------------------------------------------------
router.put('/:id/cancel', auth(), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const bookingId = Number(req.params.id);

  try {
    const booking = await getBooking(bookingId, req.user.role === 'admin' ? null : req.user.user_id);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });

    if (!['Pending', 'Confirmed'].includes(booking.status)) {
      return res.status(409).json({
        success: false,
        message: `A ${booking.status.toLowerCase()} booking cannot be cancelled.`,
      });
    }

    await transaction(async (exec) => {
      await exec(`UPDATE bookings SET status = 'Cancelled' WHERE booking_id = ?`, [bookingId]);
      await refreshRoomStatus(exec, booking.room_id);
    });

    return res.json({ success: true, message: 'Booking cancelled successfully.' });
  } catch (err) {
    console.error('Cancel booking error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/bookings/:id/confirm  ->  admin confirms a Pending booking
// ---------------------------------------------------------------------------
router.put('/:id/confirm', auth(['admin']), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const bookingId = Number(req.params.id);

  try {
    const booking = await getBooking(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    if (booking.status !== 'Pending') {
      return res.status(409).json({ success: false, message: 'Only pending bookings can be confirmed.' });
    }

    await query(`UPDATE bookings SET status = 'Confirmed' WHERE booking_id = ?`, [bookingId]);
    return res.json({ success: true, message: 'Booking confirmed.' });
  } catch (err) {
    console.error('Confirm booking error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/bookings/:id/checkin  ->  admin: Confirmed -> CheckedIn
// ---------------------------------------------------------------------------
router.put('/:id/checkin', auth(['admin']), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const bookingId = Number(req.params.id);

  try {
    const booking = await getBooking(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    if (booking.status !== 'Confirmed') {
      return res.status(409).json({ success: false, message: 'Only confirmed bookings can be checked in.' });
    }

    await query(`UPDATE bookings SET status = 'CheckedIn' WHERE booking_id = ?`, [bookingId]);
    return res.json({ success: true, message: 'Guest checked in.' });
  } catch (err) {
    console.error('Check-in error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/bookings/:id/checkout  ->  admin: CheckedIn -> CheckedOut
// Frees the room (refreshRoomStatus recomputes from remaining active bookings).
// ---------------------------------------------------------------------------
router.put('/:id/checkout', auth(['admin']), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const bookingId = Number(req.params.id);

  try {
    const booking = await getBooking(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    if (booking.status !== 'CheckedIn') {
      return res.status(409).json({ success: false, message: 'Only checked-in bookings can be checked out.' });
    }

    await transaction(async (exec) => {
      await exec(`UPDATE bookings SET status = 'CheckedOut' WHERE booking_id = ?`, [bookingId]);
      await refreshRoomStatus(exec, booking.room_id);
    });

    return res.json({ success: true, message: 'Guest checked out.' });
  } catch (err) {
    console.error('Check-out error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
