/**
 * Shared helpers used across routes.
 */

/** Booking statuses that occupy a room and therefore block availability. */
const ACTIVE_BOOKING_STATUSES = ['Pending', 'Confirmed', 'CheckedIn'];

/**
 * Recompute a room's `status` column based on its active bookings.
 * A room is 'Booked' while it has any non-cancelled, non-checked-out booking,
 * otherwise it returns to 'Available'. Maintenance is never auto-overridden.
 *
 * @param {Function} exec - `(sql, params) => Promise<rows>` (pool query or transaction executor)
 * @param {number} roomId
 */
const refreshRoomStatus = async (exec, roomId) => {
  const rows = await exec(
    `SELECT COUNT(*) AS cnt
       FROM bookings
      WHERE room_id = ?
        AND status IN (${ACTIVE_BOOKING_STATUSES.map(() => '?').join(',')})`,
    [roomId, ...ACTIVE_BOOKING_STATUSES]
  );
  const count = Number(rows[0].cnt);
  if (count === 0) {
    // Only flip back to 'Available' if it is not under maintenance.
    await exec(
      `UPDATE rooms SET status = 'Available' WHERE room_id = ? AND status <> 'Maintenance'`,
      [roomId]
    );
    return 'Available';
  }
  await exec(`UPDATE rooms SET status = 'Booked' WHERE room_id = ?`, [roomId]);
  return 'Booked';
};

module.exports = { ACTIVE_BOOKING_STATUSES, refreshRoomStatus };
