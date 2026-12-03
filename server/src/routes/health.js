const express = require('express');
const mongoose = require('mongoose');
const { User, Ticket, Transaction, AuditLog } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  if (!connected) return res.status(503).json({ status: 'error', database: 'disconnected' });
  const [users, tickets, transactions, audit_logs] = await Promise.all([
    User.countDocuments(), Ticket.countDocuments(), Transaction.countDocuments(), AuditLog.countDocuments(),
  ]);
  res.json({ status: 'ok', database: 'connected', collections: { users, tickets, transactions, audit_logs } });
}));

module.exports = router;
