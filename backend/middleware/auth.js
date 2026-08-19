/**
 * Authentication & role-based access control middleware.
 *
 * Protects routes by verifying the JWT in the Authorization header and
 * optionally restricting access to specific roles.
 *
 * Usage:
 *   router.get('/admin-only', auth(['admin']), handler)
 *   router.get('/any-authenticated', auth(), handler)
 */
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-production';

const auth = (roles = []) => (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token. Please log in again.' });
  }

  if (roles.length > 0 && !roles.includes(decoded.role)) {
    return res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
  }

  req.user = decoded;
  return next();
};

module.exports = auth;
