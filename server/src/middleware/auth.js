const jwt = require('jsonwebtoken');
const { User } = require('../models');

const USER_FIELDS = 'user_id name email phone address user_type is_active';

function readToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

// Verifies the JWT in the "Authorization: Bearer <token>" header
async function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Please log in to continue' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Session expired. Please log in again' });
  }
  try {
    const user = await User.findOne({ user_id: payload.userId }).select(`${USER_FIELDS} -_id`).lean();
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Account not found or deactivated' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Like authenticate, but lets visitors through (req.user = null when not logged in)
async function optionalAuth(req, res, next) {
  req.user = null;
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findOne({ user_id: payload.userId }).select(`${USER_FIELDS} -_id`).lean();
    if (user && user.is_active) req.user = user;
  } catch (err) {
    req.user = null;
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.user && req.user.user_type === 'admin') return next();
  return res.status(403).json({ error: 'Admin access required' });
}

module.exports = { authenticate, optionalAuth, requireAdmin };
