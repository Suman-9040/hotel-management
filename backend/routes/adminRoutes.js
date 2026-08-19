/**
 * Admin routes for customer management.
 * view / search / edit / deactivate customer accounts.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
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
// GET /api/admin/customers?q=  ->  list / search customers
// ---------------------------------------------------------------------------
router.get('/customers', auth(['admin']), async (req, res) => {
  const { q } = req.query;
  let sql = `SELECT user_id, name, email, phone, role, is_active, created_at
               FROM users WHERE role = 'customer'`;
  const params = [];

  if (q) {
    sql += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
    const like = `%${String(q).replace(/[%_]/g, '\\$&')}%`;
    params.push(like, like, like);
  }
  sql += ' ORDER BY created_at DESC';

  try {
    const rows = await query(sql, params);
    return res.json({
      success: true,
      customers: rows.map((c) => ({
        ...c,
        is_active: c.is_active === 1 || c.is_active === true,
      })),
    });
  } catch (err) {
    console.error('List customers error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/admin/customers/:id  ->  edit a customer (profile / optional password)
// ---------------------------------------------------------------------------
router.put(
  '/customers/:id',
  auth(['admin']),
  [
    param('id').isInt({ min: 1 }).withMessage('Invalid customer id'),
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
    body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
    body('phone').optional({ nullable: true }).trim().isLength({ max: 20 }).withMessage('Phone too long'),
    body('is_active').optional().isIn([0, 1, '0', '1', true, false]).withMessage('is_active must be 0 or 1'),
    body('password')
      .optional({ nullable: true })
      .isLength({ min: 8, max: 100 })
      .withMessage('Password must be at least 8 characters'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const customerId = Number(req.params.id);
    const { name, email, phone, is_active, password } = req.body;

    try {
      const rows = await query('SELECT * FROM users WHERE user_id = ? AND role = ?', [customerId, 'customer']);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Customer not found.' });
      }

      let newPassword = rows[0].password;
      if (password) {
        newPassword = await bcrypt.hash(password, 10);
      }

      const active = is_active === undefined ? rows[0].is_active : Number(is_active) === 1 || is_active === true;

      const result = await query(
        `UPDATE users SET name = ?, email = ?, phone = ?, password = ?, is_active = ? WHERE user_id = ?`,
        [name, email, phone || null, newPassword, active ? 1 : 0, customerId]
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: 'Customer not found.' });
      }
      return res.json({ success: true, message: 'Customer updated.' });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, message: 'Another account already uses this email.' });
      }
      console.error('Update customer error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PUT /api/admin/customers/:id/activate   ->  reactivate a customer
// PUT /api/admin/customers/:id/deactivate -> deactivate a customer
// ---------------------------------------------------------------------------
const setActive = (activeValue) => async (req, res) => {
  const customerId = Number(req.params.id);
  try {
    const rows = await query('SELECT user_id FROM users WHERE user_id = ? AND role = ?', [customerId, 'customer']);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    await query('UPDATE users SET is_active = ? WHERE user_id = ?', [activeValue, customerId]);
    return res.json({
      success: true,
      message: activeValue === 1 ? 'Customer reactivated.' : 'Customer deactivated.',
    });
  } catch (err) {
    console.error('Set customer active error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
};

router.put('/customers/:id/deactivate', auth(['admin']), [param('id').isInt({ min: 1 })], (req, res) => {
  if (handleValidation(req, res)) return;
  return setActive(0)(req, res);
});

router.put('/customers/:id/activate', auth(['admin']), [param('id').isInt({ min: 1 })], (req, res) => {
  if (handleValidation(req, res)) return;
  return setActive(1)(req, res);
});

module.exports = router;
