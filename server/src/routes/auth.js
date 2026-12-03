const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, createWithId, HIDE } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const { logAction } = require('../utils/logger');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\d{10}$/;

function signToken(user) {
  return jwt.sign({ userId: user.user_id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

function publicUser(u) {
  return {
    user_id: u.user_id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    address: u.address,
    user_type: u.user_type,
  };
}

// 1.1 User Registration
router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, phone, password, address } = req.body || {};

  if (!name || !email || !phone || !password) {
    return res.status(400).json({ error: 'Name, email, phone number and password are required' });
  }
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Invalid email address' });
  if (!PHONE_RE.test(String(phone))) {
    return res.status(400).json({ error: 'Phone number must be 10 digits' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const duplicate = async () => {
    await logAction(null, `Registration failed: email already registered (${cleanEmail})`, 'FAILED');
    return res.status(409).json({ error: 'Email already registered' });
  };
  if (await User.exists({ email: cleanEmail })) return duplicate();

  let user;
  try {
    user = await createWithId(User, 'users', 'user_id', {
      name: String(name).trim(),
      email: cleanEmail,
      phone: String(phone),
      address: address ? String(address).trim() : null,
      password_hash: bcrypt.hashSync(String(password), 10),
      user_type: 'user',
    });
  } catch (err) {
    if (err.code === 11000) return duplicate(); // two sign-ups with the same email at the same moment
    throw err;
  }

  await logAction(user.user_id, 'User registered');
  res.status(201).json({
    message: 'Registration successful',
    token: signToken(user),
    user: publicUser(user),
  });
}));

// 1.1 User Login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail }).select(HIDE).lean();

  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    await logAction(user ? user.user_id : null, `Login failed (${cleanEmail})`, 'FAILED');
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (!user.is_active) {
    await logAction(user.user_id, 'Login blocked: account deactivated', 'FAILED');
    return res.status(403).json({ error: 'Your account has been deactivated' });
  }

  await logAction(user.user_id, 'User logged in');
  res.json({ message: 'Login successful', token: signToken(user), user: publicUser(user) });
}));

// Current user (used by the dashboard)
router.get('/me', authenticate, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
