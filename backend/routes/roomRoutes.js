/**
 * Room routes: list rooms, availability check, admin CRUD.
 */
const express = require('express');
const { body, param, query: queryValidator, validationResult } = require('express-validator');

const { query } = require('../config/db');
const auth = require('../middleware/auth');
const { ACTIVE_BOOKING_STATUSES } = require('../utils');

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

const roomValidation = [
  body('room_number').trim().isLength({ min: 1, max: 20 }).withMessage('Room number is required (max 20 chars)'),
  body('room_type')
    .isIn(['Single', 'Double', 'Deluxe', 'Suite'])
    .withMessage('Room type must be Single, Double, Deluxe or Suite'),
  body('price_per_night').isFloat({ min: 0.01 }).withMessage('Price per night must be a positive number'),
  body('capacity').isInt({ min: 1, max: 10 }).withMessage('Capacity must be 1-10'),
  body('status')
    .optional({ nullable: true })
    .isIn(['Available', 'Booked', 'Maintenance'])
    .withMessage('Invalid room status'),
  body('image_url')
    .optional({ nullable: true })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Image URL must be a valid http(s) URL'),
];

/** Validate that a date range is sane: today <= check_in < check_out. */
const validateDateRange = (checkIn, checkOut) => {
  const inDate = new Date(checkIn + 'T00:00:00Z');
  const outDate = new Date(checkOut + 'T00:00:00Z');
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) {
    return { ok: false, message: 'Invalid dates.' };
  }
  if (inDate < today) {
    return { ok: false, message: 'Check-in date cannot be in the past.' };
  }
  if (outDate <= inDate) {
    return { ok: false, message: 'Check-out date must be after check-in date.' };
  }
  return { ok: true };
};

const nightsBetween = (checkIn, checkOut) => {
  const inDate = new Date(checkIn + 'T00:00:00Z');
  const outDate = new Date(checkOut + 'T00:00:00Z');
  return Math.round((outDate - inDate) / 86400000);
};

// ---------------------------------------------------------------------------
// GET /api/hotels/:hotelId/rooms  ->  rooms of one hotel
// ---------------------------------------------------------------------------
router.get(
  '/hotels/:hotelId/rooms',
  [param('hotelId').isInt({ min: 1 }).withMessage('Invalid hotel id')],
  async (req, res) => {
    if (handleValidation(req, res)) return;
    const hotelId = Number(req.params.hotelId);

    try {
      const rows = await query(
        `SELECT room_id, hotel_id, room_number, room_type, price_per_night,
                capacity, status, image_url
           FROM rooms WHERE hotel_id = ? ORDER BY room_id ASC`,
        [hotelId]
      );
      return res.json({
        success: true,
        rooms: rows.map((r) => ({ ...r, price_per_night: Number(r.price_per_night) })),
      });
    } catch (err) {
      console.error('List rooms error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/rooms/availability?hotelId=&checkIn=&checkOut=
// Returns rooms free for the whole date range.
// ---------------------------------------------------------------------------
router.get(
  '/availability',
  [
    queryValidator('hotelId').isInt({ min: 1 }).withMessage('hotelId is required'),
    queryValidator('checkIn').isISO8601().withMessage('checkIn must be a valid date'),
    queryValidator('checkOut').isISO8601().withMessage('checkOut must be a valid date'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const hotelId = Number(req.query.hotelId);
    const checkIn = req.query.checkIn;
    const checkOut = req.query.checkOut;

    const range = validateDateRange(checkIn, checkOut);
    if (!range.ok) return res.status(400).json({ success: false, message: range.message });

    const placeholders = ACTIVE_BOOKING_STATUSES.map(() => '?').join(',');

    try {
      const rows = await query(
        `SELECT r.room_id, r.hotel_id, r.room_number, r.room_type,
                r.price_per_night, r.capacity, r.status, r.image_url
           FROM rooms r
          WHERE r.hotel_id = ?
            AND r.status <> 'Maintenance'
            AND NOT EXISTS (
                  SELECT 1 FROM bookings b
                   WHERE b.room_id = r.room_id
                     AND b.status IN (${placeholders})
                     AND b.check_in_date  < ?
                     AND b.check_out_date > ?
                )
          ORDER BY r.price_per_night ASC`,
        [hotelId, ...ACTIVE_BOOKING_STATUSES, checkOut, checkIn]
      );
      return res.json({
        success: true,
        nights: nightsBetween(checkIn, checkOut),
        check_in_date: checkIn,
        check_out_date: checkOut,
        rooms: rows.map((r) => ({ ...r, price_per_night: Number(r.price_per_night) })),
      });
    } catch (err) {
      console.error('Availability error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/hotels/:hotelId/rooms  ->  admin creates a room
// ---------------------------------------------------------------------------
router.post(
  '/hotels/:hotelId/rooms',
  auth(['admin']),
  [param('hotelId').isInt({ min: 1 }), ...roomValidation],
  async (req, res) => {
    if (handleValidation(req, res)) return;
    const hotelId = Number(req.params.hotelId);
    const { room_number, room_type, price_per_night, capacity, status, image_url } = req.body;

    try {
      const hotel = await query('SELECT hotel_id FROM hotels WHERE hotel_id = ?', [hotelId]);
      if (hotel.length === 0) {
        return res.status(404).json({ success: false, message: 'Hotel not found.' });
      }
      const result = await query(
        `INSERT INTO rooms (hotel_id, room_number, room_type, price_per_night, capacity, status, image_url)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [hotelId, room_number, room_type, price_per_night, capacity, status || 'Available', image_url || null]
      );
      return res.status(201).json({ success: true, message: 'Room created.', room_id: result.insertId });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, message: 'A room with this number already exists in the hotel.' });
      }
      console.error('Create room error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PUT /api/rooms/:id  ->  admin updates a room (incl. marking Maintenance)
// ---------------------------------------------------------------------------
router.put('/:id', auth(['admin']), [param('id').isInt({ min: 1 }), ...roomValidation], async (req, res) => {
  if (handleValidation(req, res)) return;
  const roomId = Number(req.params.id);
  const { room_number, room_type, price_per_night, capacity, status, image_url } = req.body;

  try {
    const result = await query(
      `UPDATE rooms
          SET room_number = ?, room_type = ?, price_per_night = ?, capacity = ?, status = ?, image_url = ?
        WHERE room_id = ?`,
      [room_number, room_type, price_per_night, capacity, status || 'Available', image_url || null, roomId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Room not found.' });
    }
    return res.json({ success: true, message: 'Room updated.' });
  } catch (err) {
    console.error('Update room error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/rooms/:id  ->  admin deletes a room
// ---------------------------------------------------------------------------
router.delete('/:id', auth(['admin']), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const roomId = Number(req.params.id);

  try {
    const result = await query('DELETE FROM rooms WHERE room_id = ?', [roomId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Room not found.' });
    }
    return res.json({ success: true, message: 'Room deleted.' });
  } catch (err) {
    console.error('Delete room error:', err);
    return res.status(500).json({ success: false, message: 'Could not delete room. It may have bookings.' });
  }
});

module.exports = router;
