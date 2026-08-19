/**
 * Review routes: submit reviews (only after a CheckedOut booking), list reviews.
 */
const express = require('express');
const { body, param, validationResult } = require('express-validator');

const { query } = require('../config/db');
const auth = require('../middleware/auth');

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

// ---------------------------------------------------------------------------
// POST /api/reviews  ->  customer submits a review for a hotel
// A customer may review a hotel only after having a CheckedOut booking there,
// and only once per hotel.
// ---------------------------------------------------------------------------
router.post(
  '/',
  auth(),
  [
    body('hotel_id').isInt({ min: 1 }).withMessage('hotel_id is required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').optional({ nullable: true }).trim().isLength({ max: 2000 }).withMessage('Comment too long'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const { hotel_id, rating, comment } = req.body;

    try {
      const hotel = await query('SELECT hotel_id FROM hotels WHERE hotel_id = ?', [hotel_id]);
      if (hotel.length === 0) {
        return res.status(404).json({ success: false, message: 'Hotel not found.' });
      }

      // Must have a CheckedOut booking at this hotel.
      const stayed = await query(
        `SELECT b.booking_id
           FROM bookings b
           JOIN rooms r ON r.room_id = b.room_id
          WHERE b.user_id = ?
            AND r.hotel_id = ?
            AND b.status = 'CheckedOut'
          LIMIT 1`,
        [req.user.user_id, hotel_id]
      );
      if (stayed.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'You can only review a hotel after a completed (checked-out) stay.',
        });
      }

      try {
        const result = await query(
          'INSERT INTO reviews (user_id, hotel_id, rating, comment) VALUES (?, ?, ?, ?)',
          [req.user.user_id, hotel_id, rating, comment || null]
        );
        return res.status(201).json({ success: true, message: 'Review submitted.', review_id: result.insertId });
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ success: false, message: 'You have already reviewed this hotel.' });
        }
        throw err;
      }
    } catch (err) {
      console.error('Create review error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/hotels/:hotelId/reviews  ->  public list of reviews for a hotel
// ---------------------------------------------------------------------------
router.get(
  '/hotels/:hotelId/reviews',
  [param('hotelId').isInt({ min: 1 }).withMessage('Invalid hotel id')],
  async (req, res) => {
    if (handleValidation(req, res)) return;
    const hotelId = Number(req.params.hotelId);

    try {
      const rows = await query(
        `SELECT rv.review_id, rv.hotel_id, rv.rating, rv.comment, rv.created_at,
                u.name AS reviewer_name
           FROM reviews rv
           JOIN users u ON u.user_id = rv.user_id
          WHERE rv.hotel_id = ?
          ORDER BY rv.created_at DESC`,
        [hotelId]
      );
      const stats = await query(
        `SELECT COUNT(*) AS review_count, ROUND(COALESCE(AVG(rating), 0), 1) AS avg_rating
           FROM reviews WHERE hotel_id = ?`,
        [hotelId]
      );
      return res.json({
        success: true,
        review_count: Number(stats[0].review_count),
        avg_rating: Number(stats[0].avg_rating),
        reviews: rows.map((r) => ({ ...r, rating: Number(r.rating) })),
      });
    } catch (err) {
      console.error('List reviews error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

module.exports = router;
