/**
 * Authentication routes: register, login, current user.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');

const { query } = require('../config/db');
const auth = require('../middleware/auth');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/** Signed JWT for a user row. */
const signToken = (user) =>
  jwt.sign(
    { user_id: user.user_id, name: user.name, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

/** Public user shape (never exposes the password hash). */
const publicUser = (u) => ({
  user_id: u.user_id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  is_active: u.is_active === 1 || u.is_active === true,
  created_at: u.created_at,
});

/** Shared validation-error handler. */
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
// POST /api/auth/register  ->  create a customer account
// ---------------------------------------------------------------------------
router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
    body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
    body('password')
      .isLength({ min: 8, max: 100 })
      .withMessage('Password must be at least 8 characters'),
    body('phone')
      .optional({ nullable: true })
      .trim()
      .isLength({ max: 20 })
      .withMessage('Phone must be at most 20 characters'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const { name, email, phone } = req.body;
    const password = String(req.body.password);

    try {
      const existing = await query('SELECT user_id FROM users WHERE email = ?', [email]);
      if (existing.length > 0) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }

      const hashed = await bcrypt.hash(password, 10);
      const result = await query(
        'INSERT INTO users (name, email, password, phone, role) VALUES (?, ?, ?, ?, ?)',
        [name, email, hashed, phone || null, 'customer']
      );

      const user = {
        user_id: result.insertId,
        name,
        email,
        phone: phone || null,
        role: 'customer',
        is_active: 1,
        created_at: new Date(),
      };

      return res.status(201).json({
        success: true,
        message: 'Account created successfully.',
        token: signToken(user),
        user: publicUser(user),
      });
    } catch (err) {
      console.error('Register error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/auth/login  ->  issue JWT
// ---------------------------------------------------------------------------
router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res) => {
    if (handleValidation(req, res)) return;

    const { email, password } = req.body;

    try {
      const rows = await query('SELECT * FROM users WHERE email = ?', [email]);
      if (rows.length === 0) {
        return res.status(401).json({ success: false, message: 'Invalid email or password.' });
      }

      const user = rows[0];
      if (Number(user.is_active) !== 1) {
        return res.status(403).json({ success: false, message: 'This account has been deactivated. Contact support.' });
      }

      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        return res.status(401).json({ success: false, message: 'Invalid email or password.' });
      }

      return res.json({
        success: true,
        message: 'Logged in successfully.',
        token: signToken(user),
        user: publicUser(user),
      });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/auth/me  ->  current authenticated user
// ---------------------------------------------------------------------------
router.get('/me', auth(), async (req, res) => {
  try {
    const rows = await query(
      'SELECT user_id, name, email, phone, role, is_active, created_at FROM users WHERE user_id = ?',
      [req.user.user_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (Number(rows[0].is_active) !== 1) {
      return res.status(403).json({ success: false, message: 'This account has been deactivated.' });
    }
    return res.json({ success: true, user: publicUser(rows[0]) });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
