/**
 * Admin report routes: revenue, occupancy, bookings-by-status, top hotels.
 *
 * All endpoints are admin-only and accept an optional date range via
 * `from` and `to` query params (YYYY-MM-DD). Defaults to the last 90 days.
 */
const express = require('express');

const { query } = require('../config/db');
const auth = require('../middleware/auth');
const { ACTIVE_BOOKING_STATUSES } = require('../utils');

const router = express.Router();

const defaultRange = () => {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 90);
  const iso = (d) => d.toISOString().slice(0, 10);
  return { from: iso(from), to: iso(to) };
};

const parseRange = (req) => {
  const def = defaultRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const toDate = new Date(to + 'T23:59:59');
  return { from, to, toEndOfDay: toDate.toISOString().slice(0, 10) + ' 23:59:59' };
};

// ---------------------------------------------------------------------------
// GET /api/reports/overview?from=&to=
// ---------------------------------------------------------------------------
router.get('/overview', auth(['admin']), async (req, res) => {
  const { from, to, toEndOfDay } = parseRange(req);
  const placeholders = ACTIVE_BOOKING_STATUSES.map(() => '?').join(',');

  try {
    // --- Revenue (successful payments in range, with per-hotel breakdown) ---
    const revenueRows = await query(
      `SELECT h.hotel_id, h.name AS hotel_name,
              COALESCE(SUM(p.amount), 0) AS revenue,
              COUNT(p.payment_id) AS payment_count
         FROM payments p
         JOIN bookings b ON b.booking_id = p.booking_id
         JOIN rooms r ON r.room_id = b.room_id
         JOIN hotels h ON h.hotel_id = r.hotel_id
        WHERE p.payment_status = 'Success'
          AND p.paid_at >= ?
          AND p.paid_at <= ?
        GROUP BY h.hotel_id, h.name
        ORDER BY revenue DESC`,
      [`${from} 00:00:00`, toEndOfDay]
    );
    const totalRevenue = revenueRows.reduce((sum, row) => sum + Number(row.revenue), 0);

    // --- Occupancy per hotel over the range ---
    const occupancyRows = await query(
      `SELECT h.hotel_id, h.name AS hotel_name,
              COUNT(DISTINCT r.room_id) AS total_rooms,
              COUNT(DISTINCT r.room_id) * DATEDIFF(?, ?) AS total_room_nights,
              COALESCE(SUM(CASE WHEN b.booking_id IS NOT NULL THEN
                DATEDIFF(LEAST(b.check_out_date, ?), GREATEST(b.check_in_date, ?)) ELSE 0 END), 0) AS booked_room_nights
         FROM hotels h
         JOIN rooms r ON r.hotel_id = h.hotel_id
         LEFT JOIN bookings b
           ON b.room_id = r.room_id
          AND b.status IN (${placeholders})
          AND b.check_in_date  < ?
          AND b.check_out_date > ?
        GROUP BY h.hotel_id, h.name
        ORDER BY h.hotel_id`,
      [to, from, to, from, ...ACTIVE_BOOKING_STATUSES, to, from]
    );
    const occupancy = occupancyRows.map((o) => {
      const total = Number(o.total_room_nights);
      const booked = Number(o.booked_room_nights);
      return {
        hotel_id: o.hotel_id,
        hotel_name: o.hotel_name,
        total_rooms: Number(o.total_rooms),
        total_room_nights: total,
        booked_room_nights: booked,
        occupancy_rate: total > 0 ? Math.round((booked / total) * 1000) / 10 : 0,
      };
    });

    // --- Bookings by status ---
    const statusRows = await query(
      `SELECT status, COUNT(*) AS count
         FROM bookings
        WHERE created_at >= ?
          AND created_at <= ?
        GROUP BY status
        ORDER BY count DESC`,
      [`${from} 00:00:00`, toEndOfDay]
    );
    const bookingsByStatus = statusRows.map((r) => ({ status: r.status, count: Number(r.count) }));

    // --- Top-rated hotels (only those with reviews) ---
    const topRows = await query(
      `SELECT h.hotel_id, h.name AS hotel_name, h.city,
              ROUND(AVG(rv.rating), 1) AS avg_rating,
              COUNT(rv.review_id) AS review_count
         FROM hotels h
         JOIN reviews rv ON rv.hotel_id = h.hotel_id
        GROUP BY h.hotel_id, h.name, h.city
        ORDER BY avg_rating DESC, review_count DESC
        LIMIT 10`
    );
    const topRatedHotels = topRows.map((r) => ({
      hotel_id: r.hotel_id,
      hotel_name: r.hotel_name,
      city: r.city,
      avg_rating: Number(r.avg_rating),
      review_count: Number(r.review_count),
    }));

    return res.json({
      success: true,
      range: { from, to },
      revenue: {
        total_revenue: Math.round(totalRevenue * 100) / 100,
        by_hotel: revenueRows.map((r) => ({
          hotel_id: r.hotel_id,
          hotel_name: r.hotel_name,
          revenue: Math.round(Number(r.revenue) * 100) / 100,
          payment_count: Number(r.payment_count),
        })),
      },
      occupancy,
      bookings_by_status: bookingsByStatus,
      top_rated_hotels: topRatedHotels,
    });
  } catch (err) {
    console.error('Reports error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
