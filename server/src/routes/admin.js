const express = require('express');
const { User, Ticket, Transaction, AuditLog, HIDE } = require('../models');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { logAction } = require('../utils/logger');
const { nameMap, escapeRegex, parseId } = require('../utils/lookup');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(authenticate, requireAdmin);

const round2 = (n) => Math.round(n * 100) / 100;
const rx = (v) => new RegExp(escapeRegex(v), 'i'); // case-insensitive "contains", special characters escaped
const has = (v) => typeof v === 'string' && v.trim() !== '';

// How many documents each id has: Map(id -> count). (Replaces SQL sub-selects.)
async function countBy(Model, field, match, ids) {
  if (ids.length === 0) return new Map();
  const rows = await Model.aggregate([{ $match: { ...match, [field]: { $in: ids } } }, { $group: { _id: `$${field}`, c: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [r._id, r.c]));
}

// Overview numbers
router.get('/stats', asyncHandler(async (req, res) => {
  const totalUsers = await User.countDocuments({ user_type: 'user' });
  const activeUsers = await User.countDocuments({ user_type: 'user', is_active: true });

  const listings = { available: 0, sold: 0, cancelled: 0 };
  for (const status of Object.keys(listings)) listings[status] = await Ticket.countDocuments({ status });

  // Totals are added up here (not with $sum) so they behave the same on every MongoDB
  const sales = await Transaction.find({ payment_status: 'success' }).select('ticket_price service_charge amount -_id').lean();
  const failed = await Transaction.countDocuments({ payment_status: 'failed' });
  const sum = (field) => sales.reduce((t, r) => t + r[field], 0);

  res.json({
    users: { total: totalUsers, active: activeUsers, deactivated: totalUsers - activeUsers },
    listings,
    transactions: {
      successful: sales.length,
      failed,
      ticket_value: round2(sum('ticket_price')),
      service_revenue: round2(sum('service_charge')),
      total_collected: round2(sum('amount')),
    },
    failed_actions: await AuditLog.countDocuments({ action_status: 'FAILED' }),
  });
}));

// Users. ?q= (name/email)  &status=active|inactive
router.get('/users', asyncHandler(async (req, res) => {
  const { q, status } = req.query;
  const filter = {};
  if (has(q)) filter.$or = [{ name: rx(q) }, { email: rx(q) }];
  if (status === 'active') filter.is_active = true;
  else if (status === 'inactive') filter.is_active = false;
  else if (status) return res.status(400).json({ error: 'Invalid filter: status' });

  const rows = await User.find(filter).sort({ user_id: -1 }).select('user_id name email phone user_type is_active created_at -_id').lean();
  const ids = rows.map((u) => u.user_id);
  const listingCounts = await countBy(Ticket, 'seller_id', {}, ids);
  const purchaseCounts = await countBy(Transaction, 'buyer_id', { payment_status: 'success' }, ids);

  const users = rows.map((u) => ({ ...u, listings: listingCounts.get(u.user_id) || 0, purchases: purchaseCounts.get(u.user_id) || 0 }));
  res.json({ users, message: users.length === 0 ? 'No users found' : undefined });
}));

// Deactivate / reactivate a user. Deactivating also cancels the user's available listings.
router.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const { is_active } = req.body || {};
  if (typeof is_active !== 'boolean') return res.status(400).json({ error: 'is_active (true or false) is required' });

  const id = parseId(req.params.id);
  const target = id ? await User.findOne({ user_id: id }).lean() : null;
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.user_id === req.user.user_id) return res.status(400).json({ error: 'You cannot change your own account' });
  if (target.user_type === 'admin') return res.status(400).json({ error: 'Admin accounts cannot be deactivated here' });

  // The account is switched first, so the user is locked out before their listings are cancelled
  await User.updateOne({ user_id: target.user_id }, { $set: { is_active } });
  let cancelled = 0;
  if (!is_active) {
    const r = await Ticket.updateMany(
      { seller_id: target.user_id, status: 'available' },
      { $set: { status: 'cancelled' }, $unset: { active_code: 1 } }
    );
    cancelled = r.modifiedCount;
  }

  await logAction(
    req.user.user_id,
    is_active
      ? `Admin reactivated user ${target.user_id} (${target.email})`
      : `Admin deactivated user ${target.user_id} (${target.email}); ${cancelled} available listing(s) cancelled`
  );
  res.json({
    message: is_active ? 'User reactivated' : 'User deactivated',
    cancelled_listings: cancelled,
  });
}));

// All listings. ?q= (event/venue/seller/ticket id)  &status=
router.get('/listings', asyncHandler(async (req, res) => {
  const { q, status } = req.query;
  const filter = {};
  if (has(q)) {
    const sellers = await User.find({ name: rx(q) }).select('user_id -_id').lean(); // search by seller name
    filter.$or = [
      { event_name: rx(q) }, { venue: rx(q) }, { ticket_code: rx(q) },
      ...(sellers.length ? [{ seller_id: { $in: sellers.map((s) => s.user_id) } }] : []),
    ];
  }
  if (status) {
    if (!['available', 'sold', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid filter: status' });
    filter.status = status;
  }
  const rows = await Ticket.find(filter).sort({ id: -1 })
    .select('id ticket_code event_name event_date venue seat_no ticket_type price status created_at seller_id -_id').lean();

  const sellers = await User.find({ user_id: { $in: [...new Set(rows.map((r) => r.seller_id))] } }).select('user_id name email -_id').lean();
  const sellerById = new Map(sellers.map((u) => [u.user_id, u]));
  const listings = rows.map(({ seller_id, ...t }) => ({
    ...t,
    seller_name: (sellerById.get(seller_id) || {}).name,
    seller_email: (sellerById.get(seller_id) || {}).email,
  }));
  res.json({ listings, message: listings.length === 0 ? 'No listings found' : undefined });
}));

// Remove a listing (kept in the database as cancelled). Only available listings.
router.post('/listings/:id/remove', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const t = id ? await Ticket.findOne({ id }).lean() : null;
  if (!t) return res.status(404).json({ error: 'Listing not found' });
  if (t.status !== 'available') return res.status(400).json({ error: `This listing is ${t.status} and cannot be removed` });

  const done = await Ticket.findOneAndUpdate({ id: t.id, status: 'available' }, { $set: { status: 'cancelled' }, $unset: { active_code: 1 } });
  if (!done) return res.status(400).json({ error: 'This listing is no longer available and cannot be removed' });

  const reason = req.body && req.body.reason ? ` Reason: ${String(req.body.reason).slice(0, 200)}` : '';
  await logAction(req.user.user_id, `Admin removed listing ${t.id} (seller ${t.seller_id}).${reason}`);
  res.json({ message: 'Listing removed' });
}));

// All transactions. ?status=success|failed
router.get('/transactions', asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status) {
    if (!['success', 'failed'].includes(status)) return res.status(400).json({ error: 'Invalid filter: status' });
    filter.payment_status = status;
  }
  const rows = await Transaction.find(filter).sort({ transaction_id: -1 }).select(HIDE).lean();
  const tickets = await Ticket.find({ id: { $in: [...new Set(rows.map((r) => r.ticket_id))] } }).select('id event_name -_id').lean();
  const eventById = new Map(tickets.map((t) => [t.id, t.event_name]));
  const names = await nameMap(rows.flatMap((r) => [r.buyer_id, r.seller_id]));

  const transactions = rows.map((x) => ({
    transaction_id: x.transaction_id,
    ticket_id: x.ticket_id,
    ticket_price: x.ticket_price,
    service_charge: x.service_charge,
    amount: x.amount,
    payment_method: x.payment_method,
    payment_status: x.payment_status,
    receipt_no: x.receipt_no,
    transaction_date: x.transaction_date,
    event_name: eventById.get(x.ticket_id),
    buyer_name: names.get(x.buyer_id),
    seller_name: names.get(x.seller_id),
  }));
  res.json({ transactions, message: transactions.length === 0 ? 'No transaction records found' : undefined });
}));

// System logs and audit data. ?status=SUCCESS|FAILED|CANCELLED  &q=  &page=  &limit=
router.get('/logs', asyncHandler(async (req, res) => {
  const { q, status } = req.query;
  const filter = {};
  if (status) {
    if (!['SUCCESS', 'FAILED', 'CANCELLED'].includes(status)) return res.status(400).json({ error: 'Invalid filter: status' });
    filter.action_status = status;
  }
  if (has(q)) {
    const users = await User.find({ name: rx(q) }).select('user_id -_id').lean(); // search by user name too
    filter.$or = [{ activity: rx(q) }, ...(users.length ? [{ user_id: { $in: users.map((u) => u.user_id) } }] : [])];
  }
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const total = await AuditLog.countDocuments(filter);
  const rows = await AuditLog.find(filter).sort({ log_id: -1 }).skip((page - 1) * limit).limit(limit).select(HIDE).lean();
  const names = await nameMap(rows.map((r) => r.user_id));
  const logs = rows.map((l) => ({ ...l, user_name: l.user_id ? names.get(l.user_id) || null : null }));

  res.json({ logs, total, page, pages: Math.max(Math.ceil(total / limit), 1), message: total === 0 ? 'No log entries found' : undefined });
}));

module.exports = router;
