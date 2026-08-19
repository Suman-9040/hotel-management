/**
 * Hotel routes: search with filters, detail, admin CRUD.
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

const hotelValidation = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Hotel name must be 2-150 characters'),
  body('city').trim().isLength({ min: 2, max: 100 }).withMessage('City must be 2-100 characters'),
  body('address').optional({ nullable: true }).trim().isLength({ max: 255 }).withMessage('Address too long'),
  body('description').optional({ nullable: true }).trim().isLength({ max: 5000 }).withMessage('Description too long'),
  body('star_rating')
    .optional({ nullable: true })
    .isInt({ min: 1, max: 5 })
    .withMessage('Star rating must be between 1 and 5'),
  body('image_url')
    .optional({ nullable: true })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Image URL must be a valid http(s) URL'),
];

// ---------------------------------------------------------------------------
// GET /api/hotels  ->  search / list with filters
// Query params: city, minPrice, maxPrice, starRating
// ---------------------------------------------------------------------------
router.get('/', async (req, res) => {
  const { city, minPrice, maxPrice, starRating } = req.query;

  const conditions = [];
  const params = [];

  if (city) {
    conditions.push('h.city = ?');
    params.push(String(city));
  }

  if (starRating) {
    const stars = Number(starRating);
    if (Number.isInteger(stars) && stars >= 1 && stars <= 5) {
      conditions.push('h.star_rating = ?');
      params.push(stars);
    }
  }

  if (minPrice !== undefined && minPrice !== '') {
    conditions.push('EXISTS (SELECT 1 FROM rooms rp WHERE rp.hotel_id = h.hotel_id AND rp.price_per_night >= ?)');
    params.push(Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '') {
    conditions.push('EXISTS (SELECT 1 FROM rooms rp2 WHERE rp2.hotel_id = h.hotel_id AND rp2.price_per_night <= ?)');
    params.push(Number(maxPrice));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT h.hotel_id, h.name, h.city, h.address, h.description,
           h.star_rating, h.image_url, h.created_at,
           ROUND(COALESCE(AVG(r.rating), 0), 1) AS avg_rating,
           COUNT(r.review_id) AS review_count,
           MIN(r2.price_per_night) AS min_price,
           MAX(r2.price_per_night) AS max_price,
           COUNT(DISTINCT r2.room_id) AS room_count
      FROM hotels h
      LEFT JOIN reviews r  ON r.hotel_id = h.hotel_id
      LEFT JOIN rooms   r2 ON r2.hotel_id = h.hotel_id
      ${where}
     GROUP BY h.hotel_id, h.name, h.city, h.address, h.description,
              h.star_rating, h.image_url, h.created_at
     ORDER BY h.star_rating DESC, h.hotel_id ASC`;

  try {
    const rows = await query(sql, params);
    const hotels = rows.map((h) => ({
      ...h,
      avg_rating: Number(h.avg_rating),
      review_count: Number(h.review_count),
      room_count: Number(h.room_count),
      min_price: h.min_price !== null ? Number(h.min_price) : null,
      max_price: h.max_price !== null ? Number(h.max_price) : null,
    }));
    return res.json({ success: true, count: hotels.length, hotels });
  } catch (err) {
    console.error('List hotels error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/hotels/:id  ->  hotel detail with rooms
// ---------------------------------------------------------------------------
router.get(
  '/:id',
  [param('id').isInt({ min: 1 }).withMessage('Invalid hotel id')],
  async (req, res) => {
    if (handleValidation(req, res)) return;
    const hotelId = Number(req.params.id);

    try {
      const hotelRows = await query(
        `SELECT h.*,
                ROUND(COALESCE(AVG(r.rating), 0), 1) AS avg_rating,
                COUNT(r.review_id) AS review_count
           FROM hotels h
           LEFT JOIN reviews r ON r.hotel_id = h.hotel_id
          WHERE h.hotel_id = ?
          GROUP BY h.hotel_id`,
        [hotelId]
      );
      if (hotelRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Hotel not found.' });
      }

      const roomRows = await query(
        `SELECT room_id, hotel_id, room_number, room_type, price_per_night, capacity, status, image_url
           FROM rooms
          WHERE hotel_id = ?
          ORDER BY room_id ASC`,
        [hotelId]
      );

      const hotel = {
        ...hotelRows[0],
        avg_rating: Number(hotelRows[0].avg_rating),
        review_count: Number(hotelRows[0].review_count),
      };
      return res.json({
        success: true,
        hotel,
        rooms: roomRows.map((r) => ({
          ...r,
          price_per_night: Number(r.price_per_night),
        })),
      });
    } catch (err) {
      console.error('Hotel detail error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/hotels  ->  admin creates a hotel
// ---------------------------------------------------------------------------
router.post('/', auth(['admin']), hotelValidation, async (req, res) => {
  if (handleValidation(req, res)) return;

  const { name, city, address, description, star_rating, image_url } = req.body;

  try {
    const result = await query(
      `INSERT INTO hotels (name, city, address, description, star_rating, image_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        city,
        address || null,
        description || null,
        star_rating || 3,
        image_url || null,
        req.user.user_id,
      ]
    );
    return res.status(201).json({ success: true, message: 'Hotel created.', hotel_id: result.insertId });
  } catch (err) {
    console.error('Create hotel error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/hotels/:id  ->  admin updates a hotel
// ---------------------------------------------------------------------------
router.put('/:id', auth(['admin']), [param('id').isInt({ min: 1 }), ...hotelValidation], async (req, res) => {
  if (handleValidation(req, res)) return;
  const hotelId = Number(req.params.id);

  const { name, city, address, description, star_rating, image_url } = req.body;

  try {
    const result = await query(
      `UPDATE hotels
          SET name = ?, city = ?, address = ?, description = ?,
              star_rating = ?, image_url = ?
        WHERE hotel_id = ?`,
      [name, city, address || null, description || null, star_rating || 3, image_url || null, hotelId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Hotel not found.' });
    }
    return res.json({ success: true, message: 'Hotel updated.' });
  } catch (err) {
    console.error('Update hotel error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/hotels/:id  ->  admin deletes a hotel (cascades rooms/reviews)
// ---------------------------------------------------------------------------
router.delete('/:id', auth(['admin']), [param('id').isInt({ min: 1 })], async (req, res) => {
  if (handleValidation(req, res)) return;
  const hotelId = Number(req.params.id);

  try {
    const result = await query('DELETE FROM hotels WHERE hotel_id = ?', [hotelId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Hotel not found.' });
    }
    return res.json({ success: true, message: 'Hotel deleted.' });
  } catch (err) {
    console.error('Delete hotel error:', err);
    return res.status(500).json({ success: false, message: 'Could not delete hotel. It may have bookings.' });
  }
});

module.exports = router;
